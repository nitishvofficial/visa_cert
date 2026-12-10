/**
 * VisaCert Studio — Entry-Specific Supporting Evidence Requirements & Status Model
 * Mirrors backend approval_service.resolve_entry_evidence_requirement strictly.
 */

import type { CAReviewDecision, EvidenceCategory, EvidenceRecord } from '../types.ts';

export type EntryEvidenceStatus =
  | 'evidence_missing'
  | 'uploaded'
  | 'pending_verification'
  | 'verified'
  | 'rejected'
  | 'waived';

export interface EntryEvidenceRequirement {
  requiredEvidenceLabel: string;
  recommendedCategories: Array<{ value: EvidenceCategory; label: string }>;
  defaultCategory: EvidenceCategory;
}

const CATEGORY_LABELS: Record<EvidenceCategory, string> = {
  property_document: 'Property Title Deed / Sale Deed',
  valuation_report: 'Registered Valuer Report / Valuation Document',
  bank_statement: 'Bank Statement',
  balance_certificate: 'Bank Balance Certificate',
  itr: 'Income Tax Return (ITR)',
  salary_certificate: 'Salary Certificate / Form 16',
  income_statement: 'CA Income Statement',
  loan_sanction_letter: 'Education Loan Sanction Letter',
  loan_statement: 'Loan Account Statement',
  fd_statement: 'FD / PF / LIC Policy & Value Statement',
  investment_statement: 'Demat / Mutual Fund / Investment Statement',
};

export function getEvidenceCategoryLabel(cat: EvidenceCategory): string {
  return CATEGORY_LABELS[cat] || cat.replace(/_/g, ' ');
}

export function resolveEntryEvidenceRequirement(
  annexureKey: EvidenceRecord['annexureKey'],
  row?: { accountType?: string; category?: string }
): EntryEvidenceRequirement {
  const toOpts = (cats: EvidenceCategory[]) =>
    cats.map((value) => ({ value, label: getEvidenceCategoryLabel(value) }));

  if (annexureKey === 'immovableProperties') {
    return {
      requiredEvidenceLabel:
        'Property Title Deed / Sale Deed, ownership proof, or Registered Valuer Report',
      recommendedCategories: toOpts(['property_document', 'valuation_report']),
      defaultCategory: 'property_document',
    };
  }

  if (annexureKey === 'bankBalances') {
    const acct = String(row?.accountType || '').toLowerCase();
    if (acct.includes('fixed') || acct.includes('fd')) {
      return {
        requiredEvidenceLabel: 'FD Certificate / Bank Confirmation',
        recommendedCategories: toOpts(['fd_statement', 'balance_certificate', 'bank_statement']),
        defaultCategory: 'fd_statement',
      };
    }
    return {
      requiredEvidenceLabel: 'Bank Statement / Bank Balance Certificate',
      recommendedCategories: toOpts(['bank_statement', 'balance_certificate']),
      defaultCategory: 'bank_statement',
    };
  }

  if (annexureKey === 'annualIncomes') {
    return {
      requiredEvidenceLabel: 'ITR, Form 16, Salary Certificate, or CA Income Statement',
      recommendedCategories: toOpts(['itr', 'salary_certificate', 'income_statement']),
      defaultCategory: 'itr',
    };
  }

  if (annexureKey === 'educationLoans') {
    return {
      requiredEvidenceLabel: 'Education Loan Sanction Letter / Outstanding Balance Statement',
      recommendedCategories: toOpts(['loan_sanction_letter', 'loan_statement']),
      defaultCategory: 'loan_sanction_letter',
    };
  }

  const cat = String(row?.category || '').toLowerCase();
  if (cat.includes('lic') || cat.includes('insurance')) {
    return {
      requiredEvidenceLabel: 'LIC Policy Document and Current Value Statement',
      recommendedCategories: toOpts(['fd_statement', 'investment_statement']),
      defaultCategory: 'fd_statement',
    };
  }
  if (cat.includes('gold') || cat.includes('jewel')) {
    return {
      requiredEvidenceLabel: 'Gold Valuation Document or Supporting Ownership Evidence',
      recommendedCategories: toOpts(['valuation_report', 'investment_statement']),
      defaultCategory: 'valuation_report',
    };
  }
  return {
    requiredEvidenceLabel: 'Investment / FD / PF Statement or Ownership Record',
    recommendedCategories: toOpts(['investment_statement', 'fd_statement']),
    defaultCategory: 'investment_statement',
  };
}

export function getLinkedDocumentsForEntry(
  allEvidence: EvidenceRecord[],
  certificateId: string,
  annexureKey: EvidenceRecord['annexureKey'],
  rowId: string
): EvidenceRecord[] {
  return allEvidence.filter(
    (ev) =>
      ev.certificateId === certificateId &&
      ev.annexureKey === annexureKey &&
      ev.annexureRowId === rowId
  );
}

export function resolveEntryEvidenceStatus(
  linkedDocs: EvidenceRecord[],
  reviewDecision?: CAReviewDecision
): EntryEvidenceStatus {
  const hasValidWaiver = Boolean(
    reviewDecision?.documentWaiverAuthorized &&
      (reviewDecision?.documentWaiverReason || '').trim().length >= 5
  );

  if (linkedDocs.some((d) => d.verificationStatus === 'verified')) {
    return 'verified';
  }
  if (linkedDocs.some((d) => d.verificationStatus === 'pending_verification')) {
    return 'pending_verification';
  }
  if (hasValidWaiver) {
    return 'waived';
  }
  if (linkedDocs.some((d) => d.verificationStatus === 'rejected')) {
    return 'rejected';
  }
  return 'evidence_missing';
}

export function findDuplicateEvidenceForEntry(
  linkedDocs: EvidenceRecord[],
  fileName: string,
  fileSizeBytes: number
): EvidenceRecord | undefined {
  const cleanName = fileName.trim().toLowerCase();
  return linkedDocs.find(
    (d) =>
      d.documentName.trim().toLowerCase() === cleanName &&
      d.fileSizeBytes === fileSizeBytes
  );
}

export const ENTRY_EVIDENCE_STATUS_LABELS: Record<EntryEvidenceStatus, string> = {
  evidence_missing: 'Evidence Missing',
  uploaded: 'Uploaded',
  pending_verification: 'Pending Verification',
  verified: 'Verified',
  rejected: 'Rejected',
  waived: 'Waived',
};
