import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  buildRowPayloadFromCandidate,
  parseStructuredFinancialTextImport,
  validateAndDecodeTxtBytes,
  validateStructuredCandidateWithZod,
} from '../src/infrastructure/ocr/local-ocr-adapter.ts';
import { computeCentralFinancialReport } from '../src/domain/calculations/financial-engine.ts';
import type { AnnexureData } from '../src/state/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FIXTURE_PATH = path.join(__dirname, 'fixtures', 'visacert_tourist_local_import_test.txt');

function emptyAnnexures(): AnnexureData {
  return {
    immovableProperties: [],
    bankBalances: [],
    annualIncomes: [],
    educationLoans: [],
    familySavings: [],
  };
}

describe('Local Structured TXT Import Regression Suite', () => {
  it('parses the exact uploaded visacert_tourist_local_import_test.txt cleanly with 4 candidates, 0 empty assets, 0 loans, and Net Worth = INR 11,000,000', () => {
    const rawBytes = fs.readFileSync(FIXTURE_PATH);
    const decoded = validateAndDecodeTxtBytes({
      fileName: 'visacert_tourist_local_import_test.txt',
      mimeType: 'text/plain',
      bytes: rawBytes,
    });
    assert.equal(decoded.ok, true);
    if (!decoded.ok) return;

    const parsed = parseStructuredFinancialTextImport(
      decoded.text,
      'visacert_tourist_local_import_test.txt',
      emptyAnnexures()
    );

    assert.equal(parsed.ok, true);
    assert.equal(parsed.requiresCAConfirmation, true);
    assert.equal(parsed.candidates.length, 4);

    assert.deepEqual(
      parsed.candidates.map((c) => c.targetAnnexure),
      ['immovableProperties', 'bankBalances', 'annualIncomes', 'familySavings']
    );

    // 0 education loan candidates and 0 empty asset entries
    assert.equal(
      parsed.candidates.filter((c) => c.targetAnnexure === 'educationLoans').length,
      0
    );
    assert.equal(
      parsed.candidates.some((c) => /^Asset \d+$/i.test(c.primaryLabel)),
      false
    );

    // Candidate 1: Annexure I Property fields
    const propCand = parsed.candidates[0];
    assert.equal(propCand.primaryLabel, 'Residential House');
    assert.equal(propCand.fields.propertyType, 'Residential House');
    assert.equal(propCand.fields.measurement, '2000 Sq. Ft.');
    assert.equal(propCand.fields.address, 'MVP Colony, Visakhapatnam, Andhra Pradesh 530017');
    assert.equal(propCand.fields.heldInNameOf, 'Suresh Kumar');
    assert.equal(propCand.fields.relationshipWithApplicant, 'Father');
    assert.equal(propCand.ownershipPercentage, 100);
    assert.equal(propCand.amountINR, 6000000);
    assert.equal(propCand.isAmbiguous, false);
    assert.equal(propCand.selected, true);
    assert.ok(propCand.rawBlock.includes('Property Type: Residential House'));
    assert.ok(propCand.rawBlock.includes('Measurement: 2000 Sq. Ft.'));

    // Candidate 2: Annexure II Bank Balance + Account / FDR Reference extraction
    const bankCand = parsed.candidates[1];
    assert.equal(bankCand.fields.bankName, 'State Bank of India');
    assert.equal(bankCand.fields.accountNumber, 'TEST-SAV-001');
    assert.equal(bankCand.ownershipPercentage, 100);
    assert.equal(bankCand.amountINR, 1500000);
    assert.equal(bankCand.isAmbiguous, false);
    assert.equal(bankCand.selected, true);
    assert.ok(bankCand.secondaryDetail.includes('Ref: TEST-SAV-001'));
    assert.ok(bankCand.rawBlock.includes('Account / FDR Reference: TEST-SAV-001'));
    assert.ok(bankCand.warnings.some((w) => /unsupported by bankBalances/i.test(w)));

    // Candidate 3: Annexure III Annual Income (excluded from Net Worth)
    const incCand = parsed.candidates[2];
    assert.equal(incCand.fields.earnedBy, 'Suresh Kumar');
    assert.equal(incCand.amountINR, 1200000);
    assert.equal(incCand.isAmbiguous, false);
    assert.equal(incCand.selected, true);
    assert.ok(incCand.rawBlock.includes('Annual Amount INR: 1200000'));

    // Candidate 4: Annexure V Family Savings (Gold)
    const savCand = parsed.candidates[3];
    assert.equal(savCand.fields.assetCategory, 'Gold');
    assert.equal(savCand.fields.particulars, 'Fictional family gold jewellery, 500 grams');
    assert.equal(savCand.fields.heldInNameOf, 'Suresh Kumar');
    assert.equal(savCand.ownershipPercentage, 100);
    assert.equal(savCand.amountINR, 3500000);
    assert.equal(savCand.isAmbiguous, false);
    assert.equal(savCand.selected, true);
    assert.ok(savCand.rawBlock.includes('Ownership Share: 100%'));

    // Verify accepted rows produce exact financial totals: Net Worth = 11,000,000; Annual Income excluded
    const propRow = buildRowPayloadFromCandidate(propCand);
    const bankRow = buildRowPayloadFromCandidate(bankCand);
    const incRow = buildRowPayloadFromCandidate(incCand);
    const savRow = buildRowPayloadFromCandidate(savCand);

    assert.equal(bankRow.accountNumber, 'TEST-SAV-001');
    assert.equal(propRow.relationshipWithApplicant, 'Father');
    assert.equal(propRow.heldInNameOf, 'Suresh Kumar');
    assert.equal(propRow.measurement, '2000 Sq. Ft.');
    assert.equal(propRow.address, 'MVP Colony, Visakhapatnam, Andhra Pradesh 530017');
    assert.equal(savRow.goldHeldInName, 'Suresh Kumar');

    const report = computeCentralFinancialReport({
      certificateType: 'tourist_visa',
      isEducationLoanAvailed: false,
      currency: { currencyCode: 'USD', currencySymbol: '$', exchangeRateINR: 84.5 },
      annexures: {
        immovableProperties: [
          {
            id: 'p1',
            amountINR: Number(propRow.amountINR),
            ownershipPercentage: Number(propRow.ownershipPercentage),
          },
        ],
        bankBalances: [
          {
            id: 'b1',
            amountINR: Number(bankRow.amountINR),
            ownershipPercentage: Number(bankRow.ownershipPercentage),
          },
        ],
        annualIncomes: [
          {
            id: 'i1',
            amountINR: Number(incRow.amountINR),
          },
        ],
        educationLoans: [],
        familySavings: [
          {
            id: 's1',
            amountINR: Number(savRow.amountINR),
            ownershipPercentage: Number(savRow.ownershipPercentage),
          },
        ],
      },
    });

    assert.equal(report.summary.totalAssetsINR, 11000000);
    assert.equal(report.summary.annualIncomeINR, 1200000);
    assert.equal(report.summary.loanTotalINR, 0);
    assert.equal(report.summary.loanTotalFC, 0);
    assert.equal(report.perAnnexure.educationLoans.effectiveINR, 0);
    assert.equal(report.perAnnexure.educationLoans.rowCount, 0);
  });

  it('ignores empty Entry blocks, zero-value entries, headings, warnings, and calculation check sections', () => {
    const text = `
WARNING:
Do not use this sample for any filing.

CERTIFICATE DETAILS
Certificate Type: Tourist Visa
Applicant Name: Test Person
Reporting Currency: USD

ANNEXURE V - FAMILY SAVINGS AND INVESTMENTS
Entry 1:

Entry 2:
Asset Category: PF
Particulars: EPF/HYD/001
Ownership Share: 100%
Amount INR: 0

Entry 3:
Asset Category: Gold
Particulars: Gold Bullion Coin 100g
Ownership Share: 100%
Amount INR: 750000

EXPECTED CALCULATION CHECKS
Expected Net Worth INR: 750000
Annexure V Total INR: 750000

IMPORT INSTRUCTIONS
- Review everything before accepting.
`;

    const parsed = parseStructuredFinancialTextImport(text, 'edge-empty-zero.txt', emptyAnnexures());
    assert.equal(parsed.ok, true);
    assert.equal(parsed.candidates.length, 1);
    assert.equal(parsed.candidates[0].targetAnnexure, 'familySavings');
    assert.equal(parsed.candidates[0].amountINR, 750000);
    assert.ok(parsed.globalWarnings.some((w) => /zero-value/i.test(w)));
  });

  it('handles explicit Education Loan Yes and No cases accurately', () => {
    const noLoanText = `
ANNEXURE IV - EDUCATION LOAN
Education Loan Facility: No
No education loan entry supplied.
`;
    const noParsed = parseStructuredFinancialTextImport(noLoanText, 'loan-no.txt', emptyAnnexures());
    assert.equal(noParsed.ok, true);
    assert.equal(noParsed.candidates.length, 0);
    assert.ok(noParsed.globalWarnings.some((w) => /no education loan candidate created/i.test(w)));

    const yesEmptyLoanText = `
ANNEXURE IV - EDUCATION LOAN
Education Loan Facility: Yes
`;
    const yesEmptyParsed = parseStructuredFinancialTextImport(yesEmptyLoanText, 'loan-yes-empty.txt', emptyAnnexures());
    assert.equal(yesEmptyParsed.ok, true);
    assert.equal(yesEmptyParsed.candidates.length, 0);
    assert.ok(yesEmptyParsed.globalWarnings.some((w) => /no loan record/i.test(w)));

    const yesValidLoanText = `
ANNEXURE IV - EDUCATION LOAN
Education Loan Facility: Yes
Bank Name: HDFC Credila
Account / FDR Reference: EDU-2026-901
Branch: Jubilee Hills
Loan Held In Name Of: Aarav Kumar
Amount INR: 2400000
`;
    const yesParsed = parseStructuredFinancialTextImport(yesValidLoanText, 'loan-yes-valid.txt', emptyAnnexures());
    assert.equal(yesParsed.ok, true);
    assert.equal(yesParsed.candidates.length, 1);
    const loan = yesParsed.candidates[0];
    assert.equal(loan.targetAnnexure, 'educationLoans');
    assert.equal(loan.fields.bankName, 'HDFC Credila');
    assert.equal(loan.fields.accountNumber, 'EDU-2026-901');
    assert.equal(loan.fields.branch, 'Jubilee Hills');
    assert.equal(loan.fields.loanHeldInNameOf, 'Aarav Kumar');
    assert.equal(loan.amountINR, 2400000);
    assert.deepEqual(validateStructuredCandidateWithZod(loan), []);

    // Verify accepted Education Loan remains quarantined and excluded from Net Worth
    const loanRow = buildRowPayloadFromCandidate(loan);
    const reportWithLoan = computeCentralFinancialReport({
      certificateType: 'student_visa',
      isEducationLoanAvailed: true,
      currency: { currencyCode: 'USD', currencySymbol: '$', exchangeRateINR: 100 },
      annexures: {
        immovableProperties: [],
        bankBalances: [{ id: 'b1', amountINR: 1000000, ownershipPercentage: 100 }],
        annualIncomes: [],
        educationLoans: [{ id: 'l1', amountINR: Number(loanRow.amountINR) }],
        familySavings: [],
      },
    });
    assert.equal(reportWithLoan.summary.totalAssetsINR, 1000000);
    assert.equal(reportWithLoan.summary.loanTotalINR, 2400000);
    assert.equal(reportWithLoan.summary.loanStatus, 'pending_ca_review');
  });

  it('rejects malformed text and flags missing values or ambiguous records for manual review without inference', () => {
    const malformed = parseStructuredFinancialTextImport(
      'This is completely unstructured text without any annexures or key values.',
      'malformed.txt',
      emptyAnnexures()
    );
    assert.equal(malformed.ok, false);
    assert.ok(malformed.fatalError);

    const missingAndAmbiguousText = `
ANNEXURE I - IMMOVABLE PROPERTY
Property Type: Open Plot
Address: Guntur
Ownership Share: 150%
Amount INR: NOT_A_NUMBER

ANNEXURE II - LIQUID BANK BALANCES
Account Type: Crypto Wallet
Bank Name: Axis Bank
Amount INR: 500000
`;
    const parsed = parseStructuredFinancialTextImport(
      missingAndAmbiguousText,
      'missing-ambiguous.txt',
      emptyAnnexures()
    );
    assert.equal(parsed.ok, true);
    assert.equal(parsed.candidates.length, 2);

    const prop = parsed.candidates[0];
    assert.equal(prop.amountINR, null);
    assert.equal(prop.ownershipPercentage, undefined);
    assert.equal(prop.fields.measurement, undefined);
    assert.equal(prop.isAmbiguous, true);
    assert.equal(prop.selected, false);
    assert.ok(prop.validationErrors.length > 0);
    assert.ok(prop.warnings.some((w) => /Ownership share must be/i.test(w)));
    assert.ok(prop.warnings.some((w) => /Malformed Amount INR/i.test(w)));

    const ambiguousBank = parsed.candidates[1];
    assert.equal(ambiguousBank.isAmbiguous, true);
    assert.equal(ambiguousBank.selected, false);
    assert.ok(ambiguousBank.warnings.some((w) => /Account Type missing or ambiguous/i.test(w)));
  });

  it('detects and prevents duplicate entries during repeated imports and keeps rejected rows out', () => {
    const rawText = fs.readFileSync(FIXTURE_PATH, 'utf-8');
    const firstImport = parseStructuredFinancialTextImport(rawText, 'first.txt', emptyAnnexures());
    assert.equal(firstImport.ok, true);
    assert.equal(firstImport.candidates.length, 4);

    // Simulate accepting Property & Bank, rejecting Annual Income, and accepting Gold
    const rejectedIds = new Set([firstImport.candidates[2].id]);
    const acceptedAfterReview = firstImport.candidates.filter((c) => !rejectedIds.has(c.id));

    const existingAfterAccept: AnnexureData = {
      immovableProperties: [
        {
          id: 'p1',
          propertyType: acceptedAfterReview[0].fields.propertyType,
          measurement: acceptedAfterReview[0].fields.measurement,
          address: acceptedAfterReview[0].fields.address,
          heldInNameOf: acceptedAfterReview[0].fields.heldInNameOf,
          relationshipWithApplicant: acceptedAfterReview[0].fields.relationshipWithApplicant,
          ownershipPercentage: acceptedAfterReview[0].ownershipPercentage,
          amountINR: acceptedAfterReview[0].amountINR || 0,
          amountFC: 0,
        },
      ],
      bankBalances: [
        {
          id: 'b1',
          accountType: 'savings_account',
          bankName: acceptedAfterReview[1].fields.bankName,
          accountNumber: acceptedAfterReview[1].fields.accountNumber,
          ownershipPercentage: acceptedAfterReview[1].ownershipPercentage,
          amountINR: acceptedAfterReview[1].amountINR || 0,
          amountFC: 0,
        },
      ],
      annualIncomes: [],
      educationLoans: [],
      familySavings: [
        {
          id: 's1',
          category: 'gold',
          particulars: acceptedAfterReview[2].fields.particulars,
          ownershipPercentage: acceptedAfterReview[2].ownershipPercentage,
          amountINR: acceptedAfterReview[2].amountINR || 0,
          amountFC: 0,
        },
      ],
    };

    // Rejected annual income row never entered existingAfterAccept.annualIncomes
    assert.equal(existingAfterAccept.annualIncomes.length, 0);

    // Re-import the exact same file against populated workspace
    const secondImport = parseStructuredFinancialTextImport(rawText, 'second.txt', existingAfterAccept);
    assert.equal(secondImport.ok, true);
    assert.equal(secondImport.candidates.length, 4);

    // Property, Bank, and Gold must be marked duplicate and NOT auto-selected
    assert.equal(secondImport.candidates[0].isDuplicate, true);
    assert.equal(secondImport.candidates[0].selected, false);
    assert.equal(secondImport.candidates[1].isDuplicate, true);
    assert.equal(secondImport.candidates[1].selected, false);
    assert.equal(secondImport.candidates[3].isDuplicate, true);
    assert.equal(secondImport.candidates[3].selected, false);

    // The previously rejected row (Annual Income) is NOT marked duplicate
    assert.equal(secondImport.candidates[2].isDuplicate, false);
    assert.equal(secondImport.candidates[2].selected, true);

    // Also detect duplicates appearing twice within the same file
    const inFileDup = parseStructuredFinancialTextImport(
      `
[Annexure II]
Account Type: Savings Account
Bank Name: SBI
Account / FDR Reference: DUP-001
Ownership Share: 100%
Amount INR: 500000

Account Type: Savings Account
Bank Name: SBI
Account / FDR Reference: DUP-001
Ownership Share: 100%
Amount INR: 500000
`,
      'in-file-dup.txt',
      emptyAnnexures()
    );
    assert.equal(inFileDup.ok, true);
    assert.equal(inFileDup.candidates.length, 2);
    assert.equal(inFileDup.candidates[0].isDuplicate, false);
    assert.equal(inFileDup.candidates[1].isDuplicate, true);
    assert.equal(inFileDup.candidates[1].selected, false);
  });
});
