/**
 * VisaCert Studio — Certificate Templates & PDF Definition Renderer Tests
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCertificateContent,
  buildPlainTextCertificate,
  type CertificateRenderContext,
} from '../src/domain/templates/certificate-builders.ts';
import {
  StudentVisaCertificateRenderer,
  TouristVisaCertificateRenderer,
} from '../src/infrastructure/pdf/pdf-renderers.ts';
import { computeCentralFinancialReport } from '../src/domain/calculations/financial-engine.ts';
import {
  createStudentDemoProfile,
  createTouristDemoProfile,
} from '../src/state/demo-profiles.ts';

function buildContextFromDemo(
  kind: 'student_visa' | 'tourist_visa',
  isDemoProfile: boolean
): CertificateRenderContext {
  const demo =
    kind === 'student_visa'
      ? createStudentDemoProfile()
      : createTouristDemoProfile();
  const annex = demo.annexures!;
  const report = computeCentralFinancialReport({
    certificateType: demo.certificateType,
    isEducationLoanAvailed: demo.studentClientDetails.educationLoanAvailed,
    currency: demo.currencyDetails,
    exchangeRateMeta: demo.exchangeRateMeta,
    annexures: {
      immovableProperties: annex.immovableProperties.map((r) => ({
        id: r.id,
        amountINR: r.amountINR,
        label: r.propertyType,
      })),
      bankBalances: annex.bankBalances.map((r) => ({
        id: r.id,
        amountINR: r.amountINR,
        label: r.bankName,
      })),
      familySavings: annex.familySavings.map((r) => ({
        id: r.id,
        amountINR: r.amountINR,
        label: r.particulars,
      })),
      annualIncomes: annex.annualIncomes.map((r) => ({
        id: r.id,
        amountINR: r.amountINR,
        label: r.earnedBy,
      })),
      educationLoans: annex.educationLoans.map((r) => ({
        id: r.id,
        amountINR: r.amountINR,
        label: r.bankName,
      })),
    },
  });

  return {
    certificateId: demo.certificateId || 'cert-test',
    version: '2.0.0',
    certificateType: demo.certificateType,
    lifecycleStatus: 'data_complete',
    isDemoProfile,
    caDetails: demo.caDetails,
    currencyDetails: demo.currencyDetails,
    exchangeRateMeta: demo.exchangeRateMeta,
    studentClientDetails: demo.studentClientDetails,
    touristClientDetails: demo.touristClientDetails,
    annexures: annex,
    summary: report.summary,
    rowConvertedFC: report.rowConvertedFC,
    totalAssetsWords: report.totalAssetsWords,
    annualIncomeWords: report.annualIncomeWords,
    reviewDecision: {
      status: 'pending',
      reviewedBy: '',
      notes: '',
      checklistConfirmed: false,
    },
  };
}

describe('Suite 8: Certificate Templates & pdfmake Renderers (TC-PDF)', () => {
  it('Renders Student Visa certificate without literal $ typo and includes quarantined loan & demo watermark', () => {
    const ctx = buildContextFromDemo('student_visa', true);
    const built = buildCertificateContent(ctx);

    assert.equal(built.documentTitle, 'CERTIFICATE OF FINANCIAL CAPACITY');
    assert.equal(built.notes.length, 4);
    assert.ok(built.introParagraphs[0].includes('Aarav Demo Verma, S/o Raghavendra Demo Verma'));
    assert.equal(built.introParagraphs[0].includes('Verma$'), false);
    assert.equal(built.demoWatermark, 'DEMO — FICTIONAL DATA');
    assert.ok(built.udinLabel.includes('(Manual Entry — Unverified)'));

    const plain = buildPlainTextCertificate(ctx);
    assert.ok(plain.includes('SANCTIONED EDUCATION LOAN'));
    assert.ok(plain.includes('ANNUAL FAMILY INCOME'));

    const pdfDef = StudentVisaCertificateRenderer(ctx);
    assert.equal(pdfDef.pageSize, 'A4');
    assert.ok(pdfDef.watermark);
    const serialized = JSON.stringify(pdfDef);
    assert.ok(serialized.includes('CERTIFICATE OF FINANCIAL CAPACITY'));
    assert.ok(serialized.includes('Pending CA Review'));
  });

  it('Suppresses DEMO watermark for manual non-demo data while keeping provisional CA notice', () => {
    const ctx = buildContextFromDemo('student_visa', false);
    const built = buildCertificateContent(ctx);

    assert.equal(built.demoWatermark, undefined);
    assert.ok(built.prototypeBanner.includes('PROVISIONAL DRAFT — PENDING CA REVIEW'));

    const pdfDef = StudentVisaCertificateRenderer(ctx);
    assert.equal(pdfDef.watermark, undefined);
  });

  it('Renders distinct Tourist Visa template with multi-applicant passport table and inviter pronouns', () => {
    const ctx = buildContextFromDemo('tourist_visa', true);
    const built = buildCertificateContent(ctx);

    assert.equal(built.documentTitle, 'NET WORTH CERTIFICATE');
    assert.equal(built.notes.length, 2);
    assert.equal(built.secondaryHeading, 'FINANCIAL DATA QUESTIONNAIRE OF TOURIST VISA APPLICATION');
    assert.equal(built.applicantsTable?.length, 2);
    // Female inviter generates "her parents" and "Daughter"
    assert.ok(built.introParagraphs[1].includes('inviting her parents'));
    assert.ok(built.introParagraphs[2].includes('visit their Daughter'));
    // Must NEVER render Student Visa "higher studies" paragraph
    assert.equal(built.introParagraphs.join(' ').includes('higher studies'), false);

    const pdfDef = TouristVisaCertificateRenderer(ctx);
    const serialized = JSON.stringify(pdfDef);
    assert.ok(serialized.includes('NET WORTH CERTIFICATE'));
    assert.ok(serialized.includes('Mr. Subramanian Demo Krishnan'));
    assert.ok(serialized.includes('Mrs. Kavitha Demo Krishnan'));
    assert.ok(serialized.includes('FINANCIAL DATA QUESTIONNAIRE'));
    assert.equal(serialized.includes('SANCTIONED EDUCATION LOAN'), false);
  });
});
