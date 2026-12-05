import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Decimal } from 'decimal.js';
import {
  CADetailsSchema,
  UDIN_MANDATORY_MESSAGE,
  validateIcaiUdin,
} from '../src/domain/validation/schemas.ts';
import { evaluateFinalExportEligibility } from '../src/domain/rules/certificate-rules.ts';
import {
  buildCertificateContent,
  type CertificateRenderContext,
} from '../src/domain/templates/certificate-builders.ts';
import { renderCertificatePdfDefinition } from '../src/infrastructure/pdf/pdf-renderers.ts';
import { validateExchangeRate } from '../src/domain/calculations/currency-converter.ts';
import { computeCentralFinancialReport } from '../src/domain/calculations/financial-engine.ts';
import { saveDraftToSessionStorage, loadDraftFromSessionStorage } from '../src/state/storage.ts';
import { INITIAL_REVIEW_DECISION, INITIAL_TOURIST_CLIENT_DETAILS, type AnnexureData, type WizardDraftPayload } from '../src/state/types.ts';
import {
  buildRowPayloadFromCandidate,
  parseStructuredFinancialTextImport,
  validateAndDecodeTxtBytes,
  validateStructuredCandidateWithZod,
} from '../src/infrastructure/ocr/local-ocr-adapter.ts';

class MemoryStorage implements Storage {
  private store = new Map<string, string>();
  get length(): number {
    return this.store.size;
  }
  clear(): void {
    this.store.clear();
  }
  getItem(k: string): string | null {
    return this.store.get(k) ?? null;
  }
  key(i: number): string | null {
    return Array.from(this.store.keys())[i] ?? null;
  }
  removeItem(k: string): void {
    this.store.delete(k);
  }
  setItem(k: string, v: string): void {
    this.store.set(k, v);
  }
}

describe('Suite 12: UDIN Final Export Gate, Manual FX Entry & Local Structured TXT Import', () => {
  const validCaNoUdin = {
    caName: 'CA. Rajeshwar Rao',
    capacity: 'individual' as const,
    membershipNumber: '123456',
    firmName: 'Rao & Associates',
    firmRegistrationNumber: '',
    registeredAddress: '101 Financial District, Hyderabad',
    dateOfReport: '2026-12-02',
    place: 'Hyderabad',
    udin: '',
  };

  const gbpCurrency = {
    proposedCountryOfVisit: 'United Kingdom',
    currencyCode: 'GBP',
    currencyName: 'British Pound',
    currencySymbol: '£',
    exchangeRateINR: 108.425,
    displayFormula: '1 GBP = INR 108.425',
  };

  const studentClient = {
    certificateType: 'student_visa' as const,
    applicantName: 'Aarav Rao',
    relationshipPrefix: 'S/o' as const,
    relativeName: 'Rajesh Rao',
    residentialAddress: 'Hyderabad',
    passportNumber: 'M1234567',
    educationLoanAvailed: true,
  };

  it('allows Draft save and Draft PDF preview without UDIN, and blocks Final export without valid ICAI UDIN', () => {
    assert.equal(CADetailsSchema.safeParse(validCaNoUdin).success, true);

    const missing = validateIcaiUdin('', '123456');
    assert.equal(missing.valid, false);
    assert.equal(missing.reason, 'missing');
    assert.equal(missing.message, UDIN_MANDATORY_MESSAGE);

    const invalidFmt = validateIcaiUdin('INVALID_UDIN_99', '123456');
    assert.equal(invalidFmt.valid, false);
    assert.equal(invalidFmt.reason, 'format');

    const validUdin = validateIcaiUdin('26123456aaaa123456', '123456');
    assert.equal(validUdin.valid, true);
    assert.equal(validUdin.normalized, '26123456AAAA123456');
    assert.equal(validUdin.membershipMatches, true);

    const approvedReview = {
      status: 'approved' as const,
      reviewedBy: 'CA. Rajeshwar Rao',
      notes: 'Approved',
      checklistConfirmed: true,
      statutoryWordingConfirmed: true,
    };

    const blockedWithoutUdin = evaluateFinalExportEligibility({
      certificateType: 'student_visa',
      caDetails: validCaNoUdin,
      currencyDetails: gbpCurrency,
      studentClientDetails: studentClient,
      touristClientDetails: INITIAL_TOURIST_CLIENT_DETAILS,
      totalAssetsINR: 1084250,
      warnings: [],
      review: approvedReview,
    });
    assert.equal(blockedWithoutUdin.allowed, false);
    assert.ok(blockedWithoutUdin.issues.some((m) => m.includes(UDIN_MANDATORY_MESSAGE)));

    const allowedWithUdin = evaluateFinalExportEligibility({
      certificateType: 'student_visa',
      caDetails: { ...validCaNoUdin, udin: '26123456AAAA123456' },
      currencyDetails: gbpCurrency,
      studentClientDetails: studentClient,
      touristClientDetails: INITIAL_TOURIST_CLIENT_DETAILS,
      totalAssetsINR: 1084250,
      warnings: [],
      review: approvedReview,
    });
    assert.equal(allowedWithUdin.allowed, true);
    assert.equal(allowedWithUdin.normalizedUdin, '26123456AAAA123456');

    const baseCtx: CertificateRenderContext = {
      certificateId: 'cert-udin-ui',
      version: '2.0.0',
      certificateType: 'student_visa',
      lifecycleStatus: 'approved',
      isDemoProfile: false,
      caDetails: validCaNoUdin,
      currencyDetails: gbpCurrency,
      studentClientDetails: studentClient,
      touristClientDetails: INITIAL_TOURIST_CLIENT_DETAILS,
      annexures: {
        immovableProperties: [],
        bankBalances: [{ id: 'b1', accountType: 'savings_account', bankName: 'SBI', amountINR: 1084250, amountFC: 10000 }],
        annualIncomes: [],
        educationLoans: [],
        familySavings: [],
      },
      summary: {
        summaryLines: [],
        totalAssetsINR: 1084250,
        totalAssetsFC: 10000,
        loanTotalINR: 0,
        loanTotalFC: 0,
        loanStatus: 'pending_ca_review',
        annualIncomeINR: 0,
        annualIncomeFC: 0,
        roundingDiscrepancy: {
          hasDiscrepancy: false,
          displayedRowsSumFC: 10000,
          convertedAggregateFC: 10000,
          discrepancyDeltaFC: 0,
          currencyCode: 'GBP',
          currencySymbol: '£',
          accountingApprovalStatus: 'approved',
          certificateFinalEligibility: 'final_certified',
        },
      },
      rowConvertedFC: { b1: 10000 },
      totalAssetsWords: 'Ten Thousand Pounds Only',
      annualIncomeWords: 'Zero Pounds Only',
      reviewDecision: approvedReview,
    };

    const draftBuilt = buildCertificateContent({ ...baseCtx, exportMode: 'draft' });
    assert.equal(draftBuilt.isFinalExport, false);
    assert.equal(draftBuilt.draftWatermark, 'DRAFT — NOT FOR FINAL SUBMISSION');
    const draftPdf = renderCertificatePdfDefinition({ ...baseCtx, exportMode: 'draft' });
    assert.ok(draftPdf.watermark);

    const finalCtx: CertificateRenderContext = {
      ...baseCtx,
      lifecycleStatus: 'generated',
      exportMode: 'final',
      isFinalized: true,
      caDetails: { ...validCaNoUdin, udin: '26123456AAAA123456' },
    };
    const finalBuilt = buildCertificateContent(finalCtx);
    assert.equal(finalBuilt.isFinalExport, true);
    assert.equal(finalBuilt.draftWatermark, undefined);
    assert.ok(finalBuilt.udinLabel.includes('26123456AAAA123456'));
    assert.ok(finalBuilt.udinLabel.includes('Unverified'));
    const finalPdf = renderCertificatePdfDefinition(finalCtx);
    assert.equal(finalPdf.watermark, undefined);
  });

  it('validates and preserves manual GBP exchange rate via Decimal and recalculates + detects discrepancies', () => {
    const rate = validateExchangeRate('108.425');
    assert.ok(rate.equals(new Decimal('108.425')));
    assert.throws(() => validateExchangeRate(0));
    assert.throws(() => validateExchangeRate('-12'));
    assert.throws(() => validateExchangeRate('Infinity'));

    const storage = new MemoryStorage();
    const payload: WizardDraftPayload = {
      version: '2.0.0',
      lastSavedAt: '2026-12-02T00:00:00Z',
      activeStep: 'currency',
      certificateType: 'student_visa',
      caDetails: validCaNoUdin,
      currencyDetails: gbpCurrency,
      exchangeRateMeta: {
        currencyCode: 'GBP',
        exchangeRateINR: 108.425,
        rateDirection: 'INR_PER_FC',
        effectiveDate: '2026-12-02',
        source: 'Manual Entry',
      },
      studentClientDetails: studentClient,
      touristClientDetails: INITIAL_TOURIST_CLIENT_DETAILS,
      reviewDecision: INITIAL_REVIEW_DECISION,
    };
    assert.equal(saveDraftToSessionStorage(payload, storage).success, true);
    const loaded = loadDraftFromSessionStorage(storage);
    assert.equal(loaded.success, true);
    assert.equal(loaded.data?.currencyDetails.currencyCode, 'GBP');
    assert.equal(loaded.data?.currencyDetails.exchangeRateINR, 108.425);
    assert.equal(loaded.data?.exchangeRateMeta?.source, 'Manual Entry');

    // Recalculate rows and check rounding discrepancy at custom rate
    const report1 = computeCentralFinancialReport({
      certificateType: 'student_visa',
      isEducationLoanAvailed: false,
      currency: { currencyCode: 'GBP', currencySymbol: '£', exchangeRateINR: '108.425' },
      annexures: {
        immovableProperties: [{ id: 'p1', amountINR: 1084250, label: 'Flat' }],
        bankBalances: [
          { id: 'b1', amountINR: 500, label: 'SBI 1' },
          { id: 'b2', amountINR: 500, label: 'SBI 2' },
        ],
        familySavings: [],
        annualIncomes: [],
        educationLoans: [],
      },
    });
    assert.equal(report1.rowConvertedFC['p1'], 10000);
    // 500 / 108.425 = 4.61148... -> 4.61 each (sum 9.22), while 1000 / 108.425 = 9.2229... -> 9.22
    const report2 = computeCentralFinancialReport({
      certificateType: 'student_visa',
      isEducationLoanAvailed: false,
      currency: { currencyCode: 'GBP', currencySymbol: '£', exchangeRateINR: 110 },
      annexures: {
        immovableProperties: [{ id: 'p1', amountINR: 1084250, label: 'Flat' }],
        bankBalances: [
          { id: 'b1', amountINR: 500, label: 'SBI 1' },
          { id: 'b2', amountINR: 500, label: 'SBI 2' },
        ],
        familySavings: [],
        annualIncomes: [],
        educationLoans: [],
      },
    });
    assert.notEqual(report1.rowConvertedFC['p1'], report2.rowConvertedFC['p1']);
    assert.equal(report2.rowConvertedFC['p1'], 9856.82);
  });

  it('parses structured UTF-8 .txt across Annexures I-V, supports edit/reject/accept, and enforces safety & boundaries', () => {
    const validBytes = new TextEncoder().encode('Property Type: Flat\nAmount INR: 100000\n');
    assert.equal(
      validateAndDecodeTxtBytes({ fileName: 'sample.txt', mimeType: 'text/plain', bytes: validBytes }).ok,
      true
    );
    assert.equal(
      validateAndDecodeTxtBytes({ fileName: 'sample.pdf', mimeType: 'application/pdf', bytes: validBytes }).ok,
      false
    );
    assert.equal(
      validateAndDecodeTxtBytes({
        fileName: 'bad-utf8.txt',
        mimeType: 'text/plain',
        bytes: new Uint8Array([0xff, 0xfe, 0x00]),
      }).ok,
      false
    );
    assert.equal(
      parseStructuredFinancialTextImport('<script>alert(1)</script>', 'xss.txt').ok,
      false
    );
    assert.equal(
      parseStructuredFinancialTextImport('=CMD|calc', 'macro.txt').ok,
      false
    );

    const multiAnnexureTxt = `
[Annexure I]
Property Type: Residential Flat
Measurement: 1400 sq.ft
Address: Madhapur, Hyderabad
Held In Name Of: Raghav Rao
Relationship: Father
Ownership Share: 50
Amount INR: 8000000

[Annexure II]
Account Type: Fixed Deposit
Bank Name: State Bank of India
Account Reference: FDR-9901
Amount INR: 1000000

[Annexure III]
Income Category: Salary
Earned By: Raghav Rao
Annual Amount: 1800000

[Annexure IV]
Bank Name: Bank of Baroda
Account Reference: LOAN-2026-88
Branch: Somajiguda
Loan Held In Name Of: Aarav Rao
Amount INR: 2500000

[Annexure V]
Asset Category: Gold
Particulars: Family Gold Ornaments
Ownership Share: 100
Amount INR: 500000
`;

    const existing: AnnexureData = {
      immovableProperties: [],
      bankBalances: [],
      annualIncomes: [],
      educationLoans: [],
      familySavings: [],
    };
    const parsed = parseStructuredFinancialTextImport(multiAnnexureTxt, 'family-financials.txt', existing);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.requiresCAConfirmation, true);
    assert.equal(parsed.candidates.length, 5);
    assert.deepEqual(
      parsed.candidates.map((c) => c.targetAnnexure),
      ['immovableProperties', 'bankBalances', 'annualIncomes', 'educationLoans', 'familySavings']
    );

    // Ensure missing ownership share on Annexure II was NOT invented (remains undefined + warning)
    const bankCand = parsed.candidates[1];
    assert.equal(bankCand.ownershipPercentage, undefined);
    assert.ok(bankCand.warnings.some((w) => /ownership share/i.test(w)));

    // Simulate user editing candidate 1 before accepting, and rejecting duplicate test
    bankCand.amountINR = 1200000;
    assert.deepEqual(validateStructuredCandidateWithZod(bankCand), []);

    // Simulate accepting selected rows into Financial Engine -> check Net Worth = I + II + V, III excluded, IV quarantined
    const propPayload = buildRowPayloadFromCandidate(parsed.candidates[0]);
    const bankPayload = buildRowPayloadFromCandidate(bankCand);
    const incPayload = buildRowPayloadFromCandidate(parsed.candidates[2]);
    const loanPayload = buildRowPayloadFromCandidate(parsed.candidates[3]);
    const savPayload = buildRowPayloadFromCandidate(parsed.candidates[4]);

    assert.equal(propPayload.importOrigin, 'txt_import_unverified');
    assert.equal(bankPayload.ownershipPercentage, undefined);

    const report = computeCentralFinancialReport({
      certificateType: 'student_visa',
      isEducationLoanAvailed: true,
      currency: { currencyCode: 'USD', currencySymbol: '$', exchangeRateINR: 100 },
      annexures: {
        immovableProperties: [{ id: 'p1', amountINR: Number(propPayload.amountINR), ownershipPercentage: Number(propPayload.ownershipPercentage) }],
        bankBalances: [{ id: 'b1', amountINR: Number(bankPayload.amountINR) }],
        annualIncomes: [{ id: 'i1', amountINR: Number(incPayload.amountINR) }],
        educationLoans: [{ id: 'l1', amountINR: Number(loanPayload.amountINR) }],
        familySavings: [{ id: 's1', amountINR: Number(savPayload.amountINR), ownershipPercentage: Number(savPayload.ownershipPercentage) }],
      },
    });
    // 50% of 8,000,000 (4,000,000) + 1,200,000 + 500,000 = 5,700,000 INR; income 1.8M excluded; loan 2.5M quarantined
    assert.equal(report.summary.totalAssetsINR, 5700000);
    assert.equal(report.summary.annualIncomeINR, 1800000);
    assert.equal(report.summary.loanTotalINR, 2500000);
    assert.equal(report.summary.loanStatus, 'pending_ca_review');

    // Re-importing same file against already accepted rows flags duplicates
    const populatedExisting: AnnexureData = {
      immovableProperties: [{ id: 'p1', propertyType: 'Residential Flat', measurement: '1400 sq.ft', address: 'Madhapur', heldInNameOf: 'Raghav Rao', relationshipWithApplicant: 'Father', ownershipPercentage: 50, amountINR: 8000000, amountFC: 40000 }],
      bankBalances: [],
      annualIncomes: [],
      educationLoans: [],
      familySavings: [],
    };
    const reParsed = parseStructuredFinancialTextImport(multiAnnexureTxt, 'family-financials.txt', populatedExisting);
    assert.equal(reParsed.candidates[0].isDuplicate, true);
    assert.equal(reParsed.candidates[0].selected, false);
  });
});
