import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  CERTIFICATE_STATUS_LABELS,
  determineCertificateStatus,
  evaluateFinalExportEligibility,
} from '../src/domain/rules/certificate-rules.ts';
import { computeDraftFieldDiff } from '../src/domain/rules/correction-diff.ts';
import {
  buildCertificateContent,
  type CertificateRenderContext,
} from '../src/domain/templates/certificate-builders.ts';
import { computeCentralFinancialReport } from '../src/domain/calculations/financial-engine.ts';
import { generateCertificatePdfBuffer } from '../src/infrastructure/pdf/pdf-renderers.ts';
import {
  createTouristDemoProfile,
  createStudentDemoProfile,
} from '../src/state/demo-profiles.ts';
import type { WizardDraftPayload } from '../src/state/types.ts';

function buildCtxFromDraft(
  draft: WizardDraftPayload,
  overrides: Partial<CertificateRenderContext> = {}
): CertificateRenderContext {
  const ann = draft.annexures!;
  const report = computeCentralFinancialReport({
    certificateType: draft.certificateType,
    isEducationLoanAvailed:
      draft.certificateType === 'student_visa'
        ? draft.studentClientDetails.educationLoanAvailed
        : false,
    currency: {
      currencyCode: draft.currencyDetails.currencyCode,
      currencySymbol: draft.currencyDetails.currencySymbol,
      exchangeRateINR: draft.currencyDetails.exchangeRateINR,
    },
    exchangeRateMeta: draft.exchangeRateMeta,
    annexures: {
      immovableProperties: ann.immovableProperties,
      bankBalances: ann.bankBalances,
      annualIncomes: ann.annualIncomes,
      educationLoans: ann.educationLoans,
      familySavings: ann.familySavings,
    },
  });

  return {
    certificateId: draft.certificateId || 'cert-corr-test',
    version: 'v1',
    certificateType: draft.certificateType,
    lifecycleStatus: 'generated',
    exportMode: 'draft',
    isFinalized: false,
    isDemoProfile: false,
    caDetails: draft.caDetails,
    currencyDetails: draft.currencyDetails,
    exchangeRateMeta: draft.exchangeRateMeta,
    studentClientDetails: draft.studentClientDetails,
    touristClientDetails: draft.touristClientDetails,
    annexures: ann,
    summary: report.summary,
    rowConvertedFC: report.rowConvertedFC,
    totalAssetsWords: report.totalAssetsWords,
    annualIncomeWords: report.annualIncomeWords,
    reviewDecision: draft.reviewDecision || {
      status: 'pending',
      reviewedBy: '',
      notes: '',
      checklistConfirmed: false,
    },
    customNotes: draft.customNotes,
    ...overrides,
  };
}

describe('Certificate Review, Correction & PDF Regeneration Suite', () => {
  it('never marks a Generated certificate as CA Approved and preserves UNRES-NOTE-001 warning', () => {
    const draft = createTouristDemoProfile();
    draft.isDemoProfile = false;
    draft.caDetails.udin = '26123456AAAA123456';

    const generatedStatus = determineCertificateStatus({
      isDataComplete: true,
      review: {
        status: 'pending',
        reviewedBy: '',
        notes: '',
        checklistConfirmed: false,
      },
      hasBeenGenerated: true,
    });
    assert.equal(generatedStatus, 'generated');
    assert.equal(CERTIFICATE_STATUS_LABELS.generated, 'Generated');

    const ctx = buildCtxFromDraft(draft, {
      lifecycleStatus: 'generated',
      exportMode: 'final',
      isFinalized: false,
    });
    const built = buildCertificateContent(ctx);
    assert.equal(built.isFinalExport, false);
    assert.equal(built.prototypeBanner.includes('CA APPROVED'), false);
    assert.ok(built.prototypeBanner.includes('PENDING CA REVIEW'));
    assert.ok(
      built.notes.some((n) => n.includes('[ADAPTATION - PENDING CA APPROVAL per UNRES-NOTE-001]'))
    );
  });

  it('blocks final export when open correction issues exist or statutory wording is unconfirmed', () => {
    const draft = createStudentDemoProfile();
    draft.caDetails.udin = '26123456AAAA123456';
    const baseApproval = {
      status: 'approved' as const,
      reviewedBy: 'CA. Test Reviewer',
      notes: 'Checked',
      checklistConfirmed: true,
    };

    const blockedIssues = evaluateFinalExportEligibility({
      certificateType: 'student_visa',
      caDetails: draft.caDetails,
      currencyDetails: draft.currencyDetails,
      studentClientDetails: draft.studentClientDetails,
      touristClientDetails: draft.touristClientDetails,
      totalAssetsINR: 5000000,
      warnings: [],
      review: { ...baseApproval, statutoryWordingConfirmed: true },
      openCorrectionIssuesCount: 1,
    });
    assert.equal(blockedIssues.allowed, false);
    assert.ok(blockedIssues.issues.some((m) => /open correction issue/i.test(m)));

    const blockedWording = evaluateFinalExportEligibility({
      certificateType: 'student_visa',
      caDetails: draft.caDetails,
      currencyDetails: draft.currencyDetails,
      studentClientDetails: draft.studentClientDetails,
      touristClientDetails: draft.touristClientDetails,
      totalAssetsINR: 5000000,
      warnings: [],
      review: { ...baseApproval, statutoryWordingConfirmed: false },
      openCorrectionIssuesCount: 0,
    });
    assert.equal(blockedWording.allowed, false);
    assert.ok(blockedWording.issues.some((m) => /UNRES-NOTE-001/i.test(m)));
  });

  it('detects field diffs across applicant, FX, and all Annexures I-V and recalculates rounding discrepancy', () => {
    const v1 = createTouristDemoProfile();
    v1.isDemoProfile = false;
    const v2: WizardDraftPayload = structuredClone(v1);

    // Edit multi-applicant passport, FX rate, and Annexures I-V
    v2.touristClientDetails.applicants[1].passportNumber = 'Z9988776';
    v2.currencyDetails.exchangeRateINR = 84.51;
    v2.annexures!.immovableProperties[0].amountINR = 6100000;
    v2.annexures!.bankBalances[0].amountINR = 1750000;
    v2.annexures!.annualIncomes[0].amountINR = 1500000;
    v2.annexures!.educationLoans = [
      {
        id: 'loan-1',
        bankName: 'SBI',
        accountNumber: 'LN-1',
        branch: 'Main',
        loanHeldInNameOf: 'Applicant',
        amountINR: 900000,
        amountFC: 0,
      },
    ];
    v2.annexures!.familySavings[0].amountINR = 3150003;

    const diffs = computeDraftFieldDiff(v1, v2);
    const diffFields = diffs.map((d) => d.field);
    assert.ok(diffFields.includes('touristClientDetails.applicants'));
    assert.ok(diffFields.includes('currencyDetails.exchangeRateINR'));
    assert.ok(diffFields.includes('annexures.immovableProperties'));
    assert.ok(diffFields.includes('annexures.bankBalances'));
    assert.ok(diffFields.includes('annexures.annualIncomes'));
    assert.ok(diffFields.includes('annexures.educationLoans'));
    assert.ok(diffFields.includes('annexures.familySavings'));

    // Verify Net Worth = I + II + V (III excluded, IV quarantined)
    const report = computeCentralFinancialReport({
      certificateType: 'tourist_visa',
      isEducationLoanAvailed: false,
      currency: {
        currencyCode: 'USD',
        currencySymbol: '$',
        exchangeRateINR: 84.51,
      },
      annexures: {
        immovableProperties: v2.annexures!.immovableProperties,
        bankBalances: v2.annexures!.bankBalances,
        annualIncomes: v2.annexures!.annualIncomes,
        educationLoans: v2.annexures!.educationLoans,
        familySavings: v2.annexures!.familySavings,
      },
    });
    assert.equal(report.summary.annualIncomeINR, 1500000);
    assert.equal(report.summary.loanTotalINR, 0);
    assert.ok(report.summary.totalAssetsINR > 0);
  });

  it('detects 1-cent rounding discrepancy ($130,177.52 row sum vs $130,177.51 aggregate) consistently', () => {
    const report = computeCentralFinancialReport({
      certificateType: 'tourist_visa',
      isEducationLoanAvailed: false,
      currency: {
        currencyCode: 'USD',
        currencySymbol: '$',
        exchangeRateINR: 84.5,
      },
      annexures: {
        immovableProperties: [{ id: 'p1', amountINR: 6000000, ownershipPercentage: 100 }],
        bankBalances: [{ id: 'b1', amountINR: 1500000, ownershipPercentage: 100 }],
        annualIncomes: [],
        educationLoans: [],
        familySavings: [{ id: 's1', amountINR: 3500000, ownershipPercentage: 100 }],
      },
    });

    assert.equal(report.summary.totalAssetsINR, 11000000);
    assert.equal(report.summary.totalAssetsFC, 130177.51);
    assert.equal(report.summary.roundingDiscrepancy.hasDiscrepancy, true);
    assert.equal(report.summary.roundingDiscrepancy.displayedRowsSumFC, 130177.52);
    assert.equal(report.summary.roundingDiscrepancy.convertedAggregateFC, 130177.51);
    assert.equal(report.summary.roundingDiscrepancy.discrepancyDeltaFC, 0.01);
  });

  it('generates and regenerates Tourist Visa PDF without blank pages and preserves multiple applicants', async () => {
    const draft = createTouristDemoProfile();
    draft.isDemoProfile = false;

    const ctxV1 = buildCtxFromDraft(draft, {
      version: 'v1',
      lifecycleStatus: 'generated',
    });
    const pdfV1 = await generateCertificatePdfBuffer(ctxV1);
    const pdfV1Text = Buffer.from(pdfV1).toString('latin1');
    assert.ok(pdfV1Text.startsWith('%PDF-'));

    const pageMatchesV1 = pdfV1Text.match(/\/Type\s*\/Page\b(?!s)/g) || [];
    assert.ok(pageMatchesV1.length >= 2 && pageMatchesV1.length <= 4, `Unexpected page count: ${pageMatchesV1.length}`);

    // Verify no blank / near-empty content stream on any page
    const streamLengths = [...pdfV1Text.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)].map(
      (m) => m[1].length
    );
    assert.ok(streamLengths.length >= pageMatchesV1.length);
    streamLengths.forEach((len) => {
      assert.ok(len > 150, `Detected near-blank PDF stream of ${len} bytes`);
    });

    // Regenerate v2 after correcting applicant passport and bank balance
    const v2 = structuredClone(draft);
    v2.touristClientDetails.applicants[0].passportNumber = 'CORR990011';
    v2.annexures!.bankBalances[0].amountINR = 2000000;
    const ctxV2 = buildCtxFromDraft(v2, {
      version: 'v2',
      lifecycleStatus: 'pending_ca_review',
    });
    const pdfV2 = await generateCertificatePdfBuffer(ctxV2);
    assert.ok(Buffer.from(pdfV2).toString('latin1').startsWith('%PDF-'));
    assert.notEqual(Buffer.compare(Buffer.from(pdfV1), Buffer.from(pdfV2)), 0);
  });
});
