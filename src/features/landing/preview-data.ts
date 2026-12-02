/**
 * VisaCert Studio — Shared Showcase Data Helpers for Public Landing Previews
 * Computes all numbers, conversions, and printable sheets through the actual domain calculation engine.
 */

import { computeCentralFinancialReport, type CentralFinancialReport } from '../../domain/calculations/financial-engine.ts';
import type { CertificateRenderContext } from '../../domain/templates/certificate-builders.ts';
import type { ExchangeRateMetadata } from '../../domain/types.ts';
import { createStudentDemoProfile, createTouristDemoProfile } from '../../state/demo-profiles.ts';
import {
  INITIAL_ANNEXURES,
  INITIAL_EXCHANGE_RATE_META,
  type WizardDraftPayload,
} from '../../state/types.ts';

export type ShowcaseProfileKey = 'student_visa' | 'tourist_visa';

export interface ShowcaseModel {
  draft: WizardDraftPayload;
  report: CentralFinancialReport;
  renderContext: CertificateRenderContext;
}

export function buildShowcaseModel(
  profileKey: ShowcaseProfileKey,
  overrideRateINR?: number
): ShowcaseModel {
  const draft =
    profileKey === 'student_visa'
      ? createStudentDemoProfile()
      : createTouristDemoProfile();

  const activeRate =
    typeof overrideRateINR === 'number' && Number.isFinite(overrideRateINR) && overrideRateINR > 0
      ? overrideRateINR
      : draft.currencyDetails.exchangeRateINR;

  const currencyDetails = {
    ...draft.currencyDetails,
    exchangeRateINR: activeRate,
    displayFormula: `1 ${draft.currencyDetails.currencyCode} = INR ${activeRate.toFixed(2)}`,
  };

  const baseRateMeta = draft.exchangeRateMeta || INITIAL_EXCHANGE_RATE_META;
  const exchangeRateMeta: ExchangeRateMetadata = {
    ...baseRateMeta,
    currencyCode: baseRateMeta.currencyCode || draft.currencyDetails.currencyCode,
    exchangeRateINR: activeRate,
    rateDirection: 'INR_PER_FC',
  };

  const annexures = draft.annexures || INITIAL_ANNEXURES;
  const reviewDecision = draft.reviewDecision || {
    status: 'pending' as const,
    reviewedBy: '',
    notes: '',
    checklistConfirmed: false,
  };

  const report = computeCentralFinancialReport({
    certificateType: draft.certificateType,
    isEducationLoanAvailed:
      draft.certificateType === 'student_visa' &&
      draft.studentClientDetails.educationLoanAvailed,
    currency: currencyDetails,
    exchangeRateMeta,
    udin: draft.caDetails.udin,
    annexures: {
      immovableProperties: annexures.immovableProperties,
      bankBalances: annexures.bankBalances,
      annualIncomes: annexures.annualIncomes,
      educationLoans: annexures.educationLoans,
      familySavings: annexures.familySavings,
    },
  });

  const renderContext: CertificateRenderContext = {
    certificateId: draft.certificateId || `cert-demo-${draft.certificateType}`,
    version: draft.version || '2.0.0',
    certificateType: draft.certificateType,
    lifecycleStatus: 'pending_ca_review',
    exportMode: 'draft',
    isFinalized: false,
    isDemoProfile: true,
    caDetails: draft.caDetails,
    currencyDetails,
    exchangeRateMeta,
    studentClientDetails: draft.studentClientDetails,
    touristClientDetails: draft.touristClientDetails,
    annexures,
    summary: report.summary,
    rowConvertedFC: report.rowConvertedFC,
    totalAssetsWords: report.totalAssetsWords,
    annualIncomeWords: report.annualIncomeWords,
    reviewDecision,
  };

  return { draft, report, renderContext };
}
