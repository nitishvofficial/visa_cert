import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ENTRY_EVIDENCE_STATUS_LABELS,
  findDuplicateEvidenceForEntry,
  getLinkedDocumentsForEntry,
  resolveEntryEvidenceRequirement,
  resolveEntryEvidenceStatus,
} from '../src/domain/rules/evidence-requirements.ts';
import { computeCentralFinancialReport } from '../src/domain/calculations/financial-engine.ts';
import type { EvidenceRecord } from '../src/domain/types.ts';

function makeEvidence(overrides: Partial<EvidenceRecord> = {}): EvidenceRecord {
  return {
    id: 'ev-1',
    certificateId: 'cert-test-1',
    annexureKey: 'immovableProperties',
    annexureRowId: 'prop-1',
    documentName: 'title_deed.pdf',
    documentCategory: 'property_document',
    mimeType: 'application/pdf',
    fileSizeBytes: 102400,
    uploadDate: '2026-12-10',
    verificationStatus: 'pending_verification',
    caRemarks: '',
    hasBinaryBlob: true,
    storageBackend: 's3',
    ...overrides,
  };
}

test('resolveEntryEvidenceRequirement returns tailored requirements for Annexures I-V and subtypes', () => {
  const prop = resolveEntryEvidenceRequirement('immovableProperties');
  assert.equal(prop.defaultCategory, 'property_document');
  assert.match(prop.requiredEvidenceLabel, /Title Deed|Sale Deed/i);

  const savings = resolveEntryEvidenceRequirement('bankBalances', {
    accountType: 'savings_account',
  });
  assert.equal(savings.defaultCategory, 'bank_statement');
  assert.match(savings.requiredEvidenceLabel, /Bank Statement/i);

  const fd = resolveEntryEvidenceRequirement('bankBalances', {
    accountType: 'fixed_deposit',
  });
  assert.equal(fd.defaultCategory, 'fd_statement');
  assert.match(fd.requiredEvidenceLabel, /FD Certificate/i);

  const income = resolveEntryEvidenceRequirement('annualIncomes');
  assert.equal(income.defaultCategory, 'itr');
  assert.match(income.requiredEvidenceLabel, /ITR/i);

  const loan = resolveEntryEvidenceRequirement('educationLoans');
  assert.equal(loan.defaultCategory, 'loan_sanction_letter');
  assert.match(loan.requiredEvidenceLabel, /Sanction Letter/i);

  const lic = resolveEntryEvidenceRequirement('familySavings', {
    category: 'lic_policy',
  });
  assert.equal(lic.defaultCategory, 'fd_statement');
  assert.match(lic.requiredEvidenceLabel, /LIC Policy/i);

  const gold = resolveEntryEvidenceRequirement('familySavings', {
    category: 'gold',
  });
  assert.equal(gold.defaultCategory, 'valuation_report');
  assert.match(gold.requiredEvidenceLabel, /Gold Valuation/i);

  const other = resolveEntryEvidenceRequirement('familySavings', {
    category: 'shares',
  });
  assert.equal(other.defaultCategory, 'investment_statement');
});

test('getLinkedDocumentsForEntry enforces strict certificate, annexureKey, and rowId isolation', () => {
  const docs: EvidenceRecord[] = [
    makeEvidence({ id: 'ev-a', certificateId: 'cert-1', annexureKey: 'bankBalances', annexureRowId: 'bank-1' }),
    makeEvidence({ id: 'ev-b', certificateId: 'cert-1', annexureKey: 'bankBalances', annexureRowId: 'bank-2' }),
    makeEvidence({ id: 'ev-c', certificateId: 'cert-2', annexureKey: 'bankBalances', annexureRowId: 'bank-1' }),
    makeEvidence({ id: 'ev-d', certificateId: 'cert-1', annexureKey: 'immovableProperties', annexureRowId: 'bank-1' }),
  ];

  const row1Docs = getLinkedDocumentsForEntry(docs, 'cert-1', 'bankBalances', 'bank-1');
  assert.equal(row1Docs.length, 1);
  assert.equal(row1Docs[0].id, 'ev-a');

  const row2Docs = getLinkedDocumentsForEntry(docs, 'cert-1', 'bankBalances', 'bank-2');
  assert.equal(row2Docs.length, 1);
  assert.equal(row2Docs[0].id, 'ev-b');

  const row3Docs = getLinkedDocumentsForEntry(docs, 'cert-1', 'bankBalances', 'bank-3');
  assert.equal(row3Docs.length, 0);
});

test('resolveEntryEvidenceStatus distinguishes missing, pending, verified, rejected, and waived', () => {
  assert.equal(resolveEntryEvidenceStatus([]), 'evidence_missing');
  assert.equal(ENTRY_EVIDENCE_STATUS_LABELS.evidence_missing, 'Evidence Missing');

  // Pending verification is NEVER treated as verified
  const pendingDoc = makeEvidence({ verificationStatus: 'pending_verification' });
  assert.equal(resolveEntryEvidenceStatus([pendingDoc]), 'pending_verification');
  assert.notEqual(resolveEntryEvidenceStatus([pendingDoc]), 'verified');

  // Rejected document never satisfies requirement
  const rejectedDoc = makeEvidence({ verificationStatus: 'rejected' });
  assert.equal(resolveEntryEvidenceStatus([rejectedDoc]), 'rejected');

  // Verified document yields verified
  const verifiedDoc = makeEvidence({ verificationStatus: 'verified' });
  assert.equal(resolveEntryEvidenceStatus([rejectedDoc, verifiedDoc]), 'verified');

  // Authorized waiver requires valid reason >= 5 chars and is never treated as verified
  assert.equal(
    resolveEntryEvidenceStatus([], {
      status: 'pending',
      reviewedBy: 'CA Test',
      notes: '',
      checklistConfirmed: false,
      documentWaiverAuthorized: true,
      documentWaiverReason: 'no',
    }),
    'evidence_missing'
  );
  assert.equal(
    resolveEntryEvidenceStatus([], {
      status: 'pending',
      reviewedBy: 'CA Test',
      notes: '',
      checklistConfirmed: false,
      documentWaiverAuthorized: true,
      documentWaiverReason: 'Original deed verified physically at CA office',
    }),
    'waived'
  );
});

test('findDuplicateEvidenceForEntry detects exact duplicate filename+size on same entry only', () => {
  const linked = [
    makeEvidence({ id: 'ev-dup', documentName: 'SBI_Statement.pdf', fileSizeBytes: 51200 }),
  ];

  const dup = findDuplicateEvidenceForEntry(linked, 'sbi_statement.pdf', 51200);
  assert.equal(dup?.id, 'ev-dup');

  const diffSize = findDuplicateEvidenceForEntry(linked, 'SBI_Statement.pdf', 99999);
  assert.equal(diffSize, undefined);

  const diffName = findDuplicateEvidenceForEntry(linked, 'HDFC_Statement.pdf', 51200);
  assert.equal(diffName, undefined);
});

test('financial-engine keeps cross-entry missing warnings isolated and flags rejected evidence as blocking', () => {
  const baseInput = {
    certificateType: 'tourist_visa' as const,
    currency: {
      currencyCode: 'USD',
      currencySymbol: '$',
      exchangeRateINR: 84.5,
      referenceRateINR: 84.5,
    },
    annexures: {
      immovableProperties: [
        { id: 'prop-1', label: 'House A', amountINR: 5_000_000, ownershipPercentage: 100 },
        { id: 'prop-2', label: 'Flat B', amountINR: 3_000_000, ownershipPercentage: 100 },
      ],
      bankBalances: [],
      annualIncomes: [],
      educationLoans: [],
      familySavings: [],
    },
    isEducationLoanAvailed: false,
  };

  // Attach evidence ONLY to prop-1; prop-2 must still report MISSING_EVIDENCE
  const resWithOneDoc = computeCentralFinancialReport({
    ...baseInput,
    evidenceRecords: [
      makeEvidence({ annexureKey: 'immovableProperties', annexureRowId: 'prop-1', verificationStatus: 'pending_verification' }),
    ],
  });
  const missingWarnings = resWithOneDoc.warnings.filter((w) => w.code === 'MISSING_EVIDENCE');
  assert.equal(missingWarnings.length, 1);
  assert.equal(missingWarnings[0].rowId, 'prop-2');

  // Rejecting prop-1's evidence raises a blocking REJECTED_EVIDENCE warning
  const resWithRejected = computeCentralFinancialReport({
    ...baseInput,
    evidenceRecords: [
      makeEvidence({ annexureKey: 'immovableProperties', annexureRowId: 'prop-1', verificationStatus: 'rejected' }),
    ],
  });
  const rejectedWarnings = resWithRejected.warnings.filter((w) => w.code === 'REJECTED_EVIDENCE');
  assert.equal(rejectedWarnings.length, 1);
  assert.equal(rejectedWarnings[0].severity, 'blocking');
  assert.equal(rejectedWarnings[0].rowId, 'prop-1');
});
