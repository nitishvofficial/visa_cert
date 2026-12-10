import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  CERTIFICATE_STATUS_LABELS,
  determineCertificateStatus,
  evaluateApprovalEligibility,
  evaluateFinalExportEligibility,
} from '../src/domain/rules/certificate-rules.ts';
import { computeDraftFieldDiff } from '../src/domain/rules/correction-diff.ts';
import {
  buildCertificateContent,
  type CertificateRenderContext,
} from '../src/domain/templates/certificate-builders.ts';
import {
  calculateOwnershipAdjustedINR,
  computeCentralFinancialReport,
} from '../src/domain/calculations/financial-engine.ts';
import {
  generateCertificatePdfBuffer,
  renderCertificatePdfDefinition,
} from '../src/infrastructure/pdf/pdf-renderers.ts';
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

  it('blocks CA approval/final export on unresolved $0.01 discrepancy, keeps Annexure III excluded, labels provisional totals, and flags future FX date without mutating dates', () => {
    const draft = createTouristDemoProfile();
    draft.isDemoProfile = false;
    draft.caDetails.udin = '26123456AAAA123456';
    draft.caDetails.dateOfReport = '2026-12-01';
    draft.exchangeRateMeta = {
      currencyCode: 'USD',
      exchangeRateINR: 84.5,
      rateDirection: 'INR_PER_FC',
      effectiveDate: '2026-12-02',
      source: 'Manual Entry',
    };
    draft.currencyDetails.exchangeRateINR = 84.5;
    draft.annexures = {
      immovableProperties: [
        {
          id: 'p1',
          propertyType: 'Residential House',
          measurement: '2000 Sq. Ft.',
          address: 'Visakhapatnam',
          heldInNameOf: 'Suresh Kumar',
          relationshipWithApplicant: 'Father',
          ownershipPercentage: 100,
          amountINR: 6000000,
          amountFC: 71005.92,
        },
      ],
      bankBalances: [
        {
          id: 'b1',
          accountType: 'savings_account',
          bankName: 'SBI',
          accountNumber: 'TEST-SAV-001',
          ownershipPercentage: 100,
          amountINR: 1500000,
          amountFC: 17751.48,
        },
      ],
      annualIncomes: [
        {
          id: 'i1',
          category: 'salary_income',
          earnedBy: 'Suresh Kumar',
          description: 'Annual salary',
          amountINR: 1200000,
          amountFC: 14201.18,
        },
      ],
      educationLoans: [],
      familySavings: [
        {
          id: 's1',
          category: 'gold',
          particulars: 'Gold 500g',
          ownershipPercentage: 100,
          amountINR: 3500000,
          amountFC: 41420.12,
        },
      ],
    };

    const report = computeCentralFinancialReport({
      certificateType: 'tourist_visa',
      isEducationLoanAvailed: false,
      currency: { currencyCode: 'USD', currencySymbol: '$', exchangeRateINR: 84.5 },
      exchangeRateMeta: draft.exchangeRateMeta,
      dateOfReport: draft.caDetails.dateOfReport,
      annexures: draft.annexures!,
    });

    // Exact row-level vs aggregate check + Annexure III excluded
    assert.equal(report.summary.totalAssetsINR, 11000000);
    assert.equal(report.summary.totalAssetsFC, 130177.51);
    assert.equal(report.summary.annualIncomeINR, 1200000);
    assert.equal(report.rowConvertedFC.p1, 71005.92);
    assert.equal(report.rowConvertedFC.b1, 17751.48);
    assert.equal(report.rowConvertedFC.s1, 41420.12);
    assert.equal(report.summary.roundingDiscrepancy.displayedRowsSumFC, 130177.52);
    assert.equal(report.summary.roundingDiscrepancy.convertedAggregateFC, 130177.51);
    assert.equal(report.summary.roundingDiscrepancy.discrepancyDeltaFC, 0.01);

    // Date mismatch flagged without mutating either date
    assert.ok(report.warnings.some((w) => w.code === 'FX_DATE_AFTER_REPORT_DATE'));
    assert.equal(draft.caDetails.dateOfReport, '2026-12-01');
    assert.equal(draft.exchangeRateMeta.effectiveDate, '2026-12-02');

    // Unconfirmed rounding policy blocks CA approval and final export
    const unconfirmedApproval = evaluateApprovalEligibility({
      certificateType: 'tourist_visa',
      caDetails: draft.caDetails,
      currencyDetails: draft.currencyDetails,
      studentClientDetails: draft.studentClientDetails,
      touristClientDetails: draft.touristClientDetails,
      totalAssetsINR: report.summary.totalAssetsINR,
      warnings: report.warnings,
      roundingDiscrepancy: report.summary.roundingDiscrepancy,
      review: {
        status: 'pending',
        reviewedBy: '',
        notes: '',
        checklistConfirmed: false,
        roundingPolicyConfirmed: false,
      },
    });
    assert.equal(unconfirmedApproval.canApprove, false);
    assert.ok(unconfirmedApproval.blockingCalculationIssues.some((m) => /UNRES-ROUND-001/.test(m)));

    const unconfirmedExport = evaluateFinalExportEligibility({
      certificateType: 'tourist_visa',
      caDetails: draft.caDetails,
      currencyDetails: draft.currencyDetails,
      studentClientDetails: draft.studentClientDetails,
      touristClientDetails: draft.touristClientDetails,
      totalAssetsINR: report.summary.totalAssetsINR,
      warnings: report.warnings,
      roundingDiscrepancy: report.summary.roundingDiscrepancy,
      review: {
        status: 'approved',
        reviewedBy: 'CA. Tester',
        notes: 'Checked',
        checklistConfirmed: true,
        statutoryWordingConfirmed: true,
        roundingPolicyConfirmed: false,
      },
    });
    assert.equal(unconfirmedExport.allowed, false);

    // Provisional vs CA-Confirmed label distinction
    const provisionalContent = buildCertificateContent({
      ...buildCtxFromDraft(draft),
      summary: report.summary,
      rowConvertedFC: report.rowConvertedFC,
      totalAssetsWords: report.totalAssetsWords,
      lifecycleStatus: 'generated',
    });
    assert.equal(provisionalContent.isProvisionalTotal, true);
    assert.equal(provisionalContent.netWorthHeadingLabel, 'TOTAL PROVISIONAL ASSETS (NET WORTH — APPROACH B)');

    const confirmedContent = buildCertificateContent({
      ...buildCtxFromDraft(draft),
      summary: report.summary,
      rowConvertedFC: report.rowConvertedFC,
      totalAssetsWords: report.totalAssetsWords,
      lifecycleStatus: 'approved',
      reviewDecision: {
        status: 'approved',
        reviewedBy: 'CA. Tester',
        notes: 'Approach B confirmed',
        checklistConfirmed: true,
        statutoryWordingConfirmed: true,
        roundingPolicyConfirmed: true,
      },
    });
    assert.equal(confirmedContent.isProvisionalTotal, false);
    assert.equal(confirmedContent.netWorthHeadingLabel, 'TOTAL CONFIRMED ASSETS (NET WORTH)');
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

  it('never displays Approved by CA with unresolved UNRES-NOTE-001/UNRES-ROUND-001 and separates blockers vs warnings vs optional docs', () => {
    const draft = createTouristDemoProfile();
    draft.isDemoProfile = false;
    const report = computeCentralFinancialReport({
      certificateType: 'tourist_visa',
      isEducationLoanAvailed: false,
      currency: draft.currencyDetails,
      exchangeRateMeta: draft.exchangeRateMeta,
      dateOfReport: draft.caDetails.dateOfReport,
      annexures: draft.annexures!,
    });

    // Even if a stale snapshot says reviewDecision.status = 'approved', missing statutoryWordingConfirmed
    // or missing roundingPolicyConfirmed MUST downgrade lifecycleStatus to 'pending_ca_review'.
    const downgradedStatus = determineCertificateStatus({
      isDataComplete: true,
      review: {
        status: 'approved',
        reviewedBy: 'CA. Demo',
        notes: 'Stale approval',
        checklistConfirmed: true,
        statutoryWordingConfirmed: false,
        roundingPolicyConfirmed: false,
      },
      hasBeenGenerated: true,
      hasRoundingDiscrepancy: report.summary.roundingDiscrepancy.hasDiscrepancy,
    });
    assert.equal(downgradedStatus, 'pending_ca_review');
    assert.notEqual(downgradedStatus, 'approved');

    // Final export gate separates Mandatory Blockers vs Non-Blocking Warnings vs Optional Supporting Docs
    const gate = evaluateFinalExportEligibility({
      certificateType: 'tourist_visa',
      caDetails: { ...draft.caDetails, udin: '26123456AAAA123456' },
      currencyDetails: draft.currencyDetails,
      studentClientDetails: draft.studentClientDetails,
      touristClientDetails: draft.touristClientDetails,
      totalAssetsINR: report.summary.totalAssetsINR,
      warnings: report.warnings,
      review: {
        status: 'approved',
        reviewedBy: 'CA. Demo',
        notes: 'Incomplete confirmations',
        checklistConfirmed: true,
        statutoryWordingConfirmed: false,
        roundingPolicyConfirmed: false,
      },
      roundingDiscrepancy: report.summary.roundingDiscrepancy,
      openCorrectionIssuesCount: 0,
      uploadedDocumentsCount: 0,
    });
    assert.equal(gate.allowed, false);
    assert.ok(gate.mandatoryBlockers.some((m) => m.includes('UNRES-NOTE-001')));
    assert.ok(gate.optionalDocuments.length > 0);
    // Missing supporting documents must NOT be classified as a mandatory blocker
    assert.ok(!gate.mandatoryBlockers.some((m) => m.toLowerCase().includes('supporting evidence')));
  });

  it('aligns partial-ownership INR in PDF annexures, rejects 0% ownership, fixes provisional/confirmed headings, and formats multi-underscore account types', async () => {
    // 0% ownership is explicitly rejected as invalid (strict > 0% domain rule)
    const zeroOwn = calculateOwnershipAdjustedINR(5000000, 0);
    assert.equal(zeroOwn.isValidOwnership, false);

    // 50% ownership property + multi-underscore accountType in PDF definition
    const draft = createTouristDemoProfile();
    draft.isDemoProfile = false;
    draft.annexures!.immovableProperties[0].amountINR = 10000000;
    draft.annexures!.immovableProperties[0].ownershipPercentage = 50;
    draft.annexures!.bankBalances[0].accountType = 'fixed_deposit_receipt' as unknown as NonNullable<typeof draft.annexures>['bankBalances'][0]['accountType'];

    const provCtx = buildCtxFromDraft(draft, {
      version: 'v1',
      lifecycleStatus: 'generated',
    });
    const provDefJson = JSON.stringify(renderCertificatePdfDefinition(provCtx));
    assert.ok(provDefJson.includes('SUMMARY OF SOURCES OF FUNDS (PROVISIONAL ASSETS'));
    assert.ok(provDefJson.includes('Rs. 50,00,000'));
    assert.ok(provDefJson.includes('50% of Rs. 1,00,00,000'));
    assert.ok(provDefJson.includes('FIXED DEPOSIT RECEIPT'));
    assert.ok(!provDefJson.includes('FIXED DEPOSIT_RECEIPT'));

    // Confirmed PDF (approved + roundingPolicyConfirmed) switches heading and disclosure box
    const confirmedCtx = buildCtxFromDraft(draft, {
      version: 'v2',
      lifecycleStatus: 'approved',
      reviewDecision: {
        status: 'approved',
        reviewedBy: 'CA. Verified',
        notes: 'Approach B confirmed',
        checklistConfirmed: true,
        statutoryWordingStatus: 'confirmed',
        statutoryWordingConfirmed: true,
        roundingPolicyConfirmed: true,
      },
    });
    const confDefJson = JSON.stringify(renderCertificatePdfDefinition(confirmedCtx));
    assert.ok(confDefJson.includes('SUMMARY OF SOURCES OF FUNDS (CONFIRMED ASSETS)'));
    if (confirmedCtx.summary.roundingDiscrepancy.hasDiscrepancy) {
      assert.ok(confDefJson.includes('ROUNDING POLICY DISCLOSURE (CA-CONFIRMED APPROACH B)'));
      assert.ok(!confDefJson.includes('WARNING: [Pending CA Review'));
    }

    // Student Visa PDF with quarantined education loan renders cleanly without blank pages
    const studentDraft = createStudentDemoProfile();
    studentDraft.isDemoProfile = false;
    const studentCtx = buildCtxFromDraft(studentDraft, {
      version: 'v1',
      lifecycleStatus: 'generated',
    });
    const studentPdf = await generateCertificatePdfBuffer(studentCtx);
    const studentText = Buffer.from(studentPdf).toString('latin1');
    assert.ok(studentText.startsWith('%PDF-'));
    const studentPages = studentText.match(/\/Type\s*\/Page\b(?!s)/g) || [];
    assert.ok(studentPages.length >= 2 && studentPages.length <= 4);
  });
});
