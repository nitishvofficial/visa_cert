/**
 * VisaCert Studio — Central Financial Engine, Ownership & Lifecycle Tests
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateOwnershipAdjustedINR,
  computeCentralFinancialReport,
} from '../src/domain/calculations/financial-engine.ts';
import {
  describeINRScale,
  determineCertificateStatus,
  evaluateApprovalEligibility,
  formatFC,
  formatINR,
} from '../src/domain/rules/certificate-rules.ts';
import {
  createStudentDemoProfile,
  createTouristDemoProfile,
} from '../src/state/demo-profiles.ts';

describe('Suite 7: Central Financial Engine, Ownership & Lifecycle Gates', () => {
  it('Calculates exact ownership-adjusted INR using Decimal half-up rounding', () => {
    const full = calculateOwnershipAdjustedINR(1000000, 100);
    assert.equal(full.isValidOwnership, true);
    assert.equal(full.effectiveINR.toNumber(), 1000000);

    const half = calculateOwnershipAdjustedINR(1250001, 50);
    assert.equal(half.isValidOwnership, true);
    assert.equal(half.effectiveINR.toNumber(), 625000.5);

    const tinyValid = calculateOwnershipAdjustedINR(1000000, 0.01);
    assert.equal(tinyValid.isValidOwnership, true);
    assert.equal(tinyValid.effectiveINR.toNumber(), 100);

    const invalidZero = calculateOwnershipAdjustedINR(500000, 0);
    assert.equal(invalidZero.isValidOwnership, false);

    const invalidNeg = calculateOwnershipAdjustedINR(500000, -1);
    assert.equal(invalidNeg.isValidOwnership, false);

    const invalidJustOver = calculateOwnershipAdjustedINR(500000, 100.01);
    assert.equal(invalidJustOver.isValidOwnership, false);

    const invalidOver = calculateOwnershipAdjustedINR(500000, 150);
    assert.equal(invalidOver.isValidOwnership, false);
  });

  it('Recomputes all rowConvertedFC values deterministically when exchange rate changes', () => {
    const baseInput = {
      certificateType: 'student_visa' as const,
      isEducationLoanAvailed: false,
      currency: {
        currencyCode: 'USD',
        currencySymbol: '$',
        exchangeRateINR: 84.5,
      },
      annexures: {
        immovableProperties: [
          { id: 'p1', amountINR: 8450000, label: 'Flat', ownerName: 'Father' },
        ],
        bankBalances: [
          { id: 'b1', amountINR: 845000, label: 'SBI' },
        ],
        familySavings: [],
        annualIncomes: [],
        educationLoans: [],
      },
    };

    const report1 = computeCentralFinancialReport(baseInput);
    assert.equal(report1.rowConvertedFC['p1'], 100000);
    assert.equal(report1.rowConvertedFC['b1'], 10000);
    assert.equal(report1.summary.totalAssetsFC, 110000);

    // Change exchange rate to 80.00
    const report2 = computeCentralFinancialReport({
      ...baseInput,
      currency: {
        currencyCode: 'USD',
        currencySymbol: '$',
        exchangeRateINR: 80.0,
      },
    });
    assert.equal(report2.rowConvertedFC['p1'], 105625);
    assert.equal(report2.rowConvertedFC['b1'], 10562.5);
    assert.equal(report2.summary.totalAssetsFC, 116187.5);
  });

  it('Flags duplicate entries, joint ownership 100%, missing evidence, and rejected evidence', () => {
    const report = computeCentralFinancialReport({
      certificateType: 'student_visa',
      isEducationLoanAvailed: false,
      currency: {
        currencyCode: 'USD',
        currencySymbol: '$',
        exchangeRateINR: 84.5,
      },
      annexures: {
        immovableProperties: [
          {
            id: 'p1',
            amountINR: 5000000,
            label: 'Flat 302',
            secondaryLabel: 'Madhapur',
            ownerName: 'Father & Mother',
          },
          {
            id: 'p2',
            amountINR: 5000000,
            label: 'Flat 302',
            secondaryLabel: 'Madhapur',
            ownerName: 'Father',
          },
        ],
        bankBalances: [],
        familySavings: [],
        annualIncomes: [],
        educationLoans: [],
      },
      evidenceRecords: [
        {
          id: 'ev1',
          certificateId: 'c1',
          annexureKey: 'immovableProperties',
          annexureRowId: 'p1',
          documentName: 'bad-scan.pdf',
          documentCategory: 'property_document',
          mimeType: 'application/pdf',
          fileSizeBytes: 1200,
          uploadDate: '2026-11-28',
          verificationStatus: 'rejected',
          caRemarks: 'Blurry',
        },
      ],
    });

    const codes = report.warnings.map((w) => w.code);
    assert.ok(codes.includes('JOINT_OWNERSHIP_100PCT'));
    assert.ok(codes.includes('POSSIBLE_DUPLICATE_ENTRY'));
    assert.ok(codes.includes('REJECTED_EVIDENCE'));
    assert.ok(codes.includes('MISSING_EVIDENCE'));
    assert.equal(report.blockingErrorCount, 1);
  });

  it('Enforces explicit CA approval gate: wizard completion alone never grants approval', () => {
    const demo = createStudentDemoProfile();
    const report = computeCentralFinancialReport({
      certificateType: 'student_visa',
      isEducationLoanAvailed: true,
      currency: demo.currencyDetails,
      annexures: {
        immovableProperties: (demo.annexures?.immovableProperties || []).map((r) => ({
          id: r.id,
          amountINR: r.amountINR,
          label: r.propertyType,
        })),
        bankBalances: (demo.annexures?.bankBalances || []).map((r) => ({
          id: r.id,
          amountINR: r.amountINR,
          label: r.bankName,
        })),
        familySavings: (demo.annexures?.familySavings || []).map((r) => ({
          id: r.id,
          amountINR: r.amountINR,
          label: r.particulars,
        })),
        annualIncomes: [],
        educationLoans: [],
      },
    });

    const eligibility = evaluateApprovalEligibility({
      certificateType: 'student_visa',
      caDetails: demo.caDetails,
      currencyDetails: demo.currencyDetails,
      studentClientDetails: demo.studentClientDetails,
      touristClientDetails: demo.touristClientDetails,
      totalAssetsINR: report.summary.totalAssetsINR,
      warnings: report.warnings,
    });

    assert.equal(eligibility.isDataComplete, true);
    assert.equal(eligibility.canApprove, true);

    // Without explicit CA decision, status is data_complete (NOT approved)
    const pendingStatus = determineCertificateStatus({
      isDataComplete: eligibility.isDataComplete,
      review: {
        status: 'pending',
        reviewedBy: '',
        notes: '',
        checklistConfirmed: false,
      },
      hasBeenGenerated: false,
    });
    assert.equal(pendingStatus, 'data_complete');

    const correctionStatus = determineCertificateStatus({
      isDataComplete: eligibility.isDataComplete,
      review: {
        status: 'correction_requested',
        reviewedBy: 'CA. Rao',
        notes: 'Fix valuation',
        checklistConfirmed: false,
      },
      hasBeenGenerated: false,
    });
    assert.equal(correctionStatus, 'pending_ca_review');

    const incompleteApprovalStatus = determineCertificateStatus({
      isDataComplete: eligibility.isDataComplete,
      review: {
        status: 'approved',
        reviewedBy: 'CA. Rao',
        notes: 'Missing statutory wording confirmation',
        checklistConfirmed: true,
        statutoryWordingConfirmed: false,
      },
      hasBeenGenerated: false,
    });
    assert.equal(incompleteApprovalStatus, 'pending_ca_review');

    const approvedStatus = determineCertificateStatus({
      isDataComplete: eligibility.isDataComplete,
      review: {
        status: 'approved',
        reviewedBy: 'CA. Rao',
        notes: 'Verified',
        checklistConfirmed: true,
        statutoryWordingConfirmed: true,
      },
      hasBeenGenerated: false,
    });
    assert.equal(approvedStatus, 'approved');

    const generatedStatus = determineCertificateStatus({
      isDataComplete: eligibility.isDataComplete,
      review: {
        status: 'approved',
        reviewedBy: 'CA. Rao',
        notes: 'Verified',
        checklistConfirmed: true,
        statutoryWordingConfirmed: true,
      },
      hasBeenGenerated: true,
    });
    assert.equal(generatedStatus, 'generated');
  });

  it('Formats Indian numbering and tourist demo profile cleanly', () => {
    assert.equal(formatINR(12500000), '1,25,00,000');
    assert.equal(formatFC(737473.47), '737,473.47');
    assert.equal(describeINRScale(15000000), '1.50 Cr');
    assert.equal(describeINRScale(450000), '4.50 Lakhs');

    const touristDemo = createTouristDemoProfile();
    assert.equal(touristDemo.certificateType, 'tourist_visa');
    assert.equal(touristDemo.touristClientDetails.applicants.length, 2);
    assert.equal(touristDemo.isDemoProfile, true);
  });
});
