/**
 * VisaCert Studio — Correction Section Mapping & Field-Level Diff Engine
 * Computes deterministic diffs between two certificate snapshots using Decimal precision.
 */

import { Decimal } from 'decimal.js';
import type {
  CorrectionSectionKey,
  FieldChangeEntry,
} from '../types.ts';
import type { WizardDraftPayload, WizardStep } from '../../state/types.ts';

export interface SectionNavigationTarget {
  step: WizardStep;
  anchorId?: string;
  label: string;
}

export const CORRECTION_SECTION_META: Record<CorrectionSectionKey, SectionNavigationTarget> = {
  applicant_details: { step: 'client', label: 'Applicant / Client Details' },
  annexure_1: { step: 'annexures', anchorId: 'annexure-1', label: 'Annexure I — Immovable Property' },
  annexure_2: { step: 'annexures', anchorId: 'annexure-2', label: 'Annexure II — Bank Balances' },
  annexure_3: { step: 'annexures', anchorId: 'annexure-3', label: 'Annexure III — Annual Income' },
  annexure_4: { step: 'annexures', anchorId: 'annexure-4', label: 'Annexure IV — Education Loan' },
  annexure_5: { step: 'annexures', anchorId: 'annexure-5', label: 'Annexure V — Family Savings' },
  currency_fx: { step: 'currency', label: 'Currency & FX Rate' },
  certificate_notes: { step: 'preview', anchorId: 'certificate-notes', label: 'Certificate Notes' },
  financial_summary: { step: 'preview', anchorId: 'financial-summary-section', label: 'Financial Summary' },
  ca_details: { step: 'ca_details', label: 'CA & Firm Details' },
};

export const MATERIAL_CORRECTION_SECTIONS = new Set<CorrectionSectionKey>([
  'applicant_details',
  'annexure_1',
  'annexure_2',
  'annexure_3',
  'annexure_4',
  'annexure_5',
  'currency_fx',
  'certificate_notes',
  'ca_details',
]);

export function computeDraftFieldDiff(
  prev: Partial<WizardDraftPayload> | null | undefined,
  next: WizardDraftPayload
): FieldChangeEntry[] {
  if (!prev) return [];
  const changes: FieldChangeEntry[] = [];

  const cmp = (
    section: CorrectionSectionKey,
    field: string,
    label: string,
    oldVal: unknown,
    newVal: unknown
  ) => {
    const a = oldVal === undefined || oldVal === null ? '' : String(oldVal).trim();
    const b = newVal === undefined || newVal === null ? '' : String(newVal).trim();
    if (a !== b) {
      changes.push({
        section,
        field,
        label,
        previousValue: a || '—',
        newValue: b || '—',
      });
    }
  };

  if (prev.caDetails && next.caDetails) {
    cmp('ca_details', 'caDetails.caName', 'CA Name', prev.caDetails.caName, next.caDetails.caName);
    cmp('ca_details', 'caDetails.membershipNumber', 'Membership No.', prev.caDetails.membershipNumber, next.caDetails.membershipNumber);
    cmp('ca_details', 'caDetails.firmName', 'Firm Name', prev.caDetails.firmName, next.caDetails.firmName);
    cmp('ca_details', 'caDetails.dateOfReport', 'Date of Report', prev.caDetails.dateOfReport, next.caDetails.dateOfReport);
    cmp('ca_details', 'caDetails.place', 'Place', prev.caDetails.place, next.caDetails.place);
    cmp('ca_details', 'caDetails.udin', 'UDIN', prev.caDetails.udin, next.caDetails.udin);
  }

  if (prev.currencyDetails && next.currencyDetails) {
    cmp(
      'currency_fx',
      'currencyDetails.proposedCountryOfVisit',
      'Proposed Country of Visit',
      prev.currencyDetails.proposedCountryOfVisit,
      next.currencyDetails.proposedCountryOfVisit
    );
    cmp('currency_fx', 'currencyDetails.currencyCode', 'Currency Code', prev.currencyDetails.currencyCode, next.currencyDetails.currencyCode);
    cmp('currency_fx', 'currencyDetails.exchangeRateINR', 'Exchange Rate (INR)', prev.currencyDetails.exchangeRateINR, next.currencyDetails.exchangeRateINR);
  }

  if (prev.exchangeRateMeta && next.exchangeRateMeta) {
    cmp('currency_fx', 'exchangeRateMeta.effectiveDate', 'FX Effective Date', prev.exchangeRateMeta.effectiveDate, next.exchangeRateMeta.effectiveDate);
    cmp('currency_fx', 'exchangeRateMeta.source', 'FX Source', prev.exchangeRateMeta.source, next.exchangeRateMeta.source);
  }

  if (prev.studentClientDetails && next.studentClientDetails) {
    cmp('applicant_details', 'studentClientDetails.applicantName', 'Student Applicant Name', prev.studentClientDetails.applicantName, next.studentClientDetails.applicantName);
    cmp('applicant_details', 'studentClientDetails.passportNumber', 'Student Passport No.', prev.studentClientDetails.passportNumber, next.studentClientDetails.passportNumber);
    cmp('applicant_details', 'studentClientDetails.residentialAddress', 'Residential Address', prev.studentClientDetails.residentialAddress, next.studentClientDetails.residentialAddress);
  }

  if (prev.touristClientDetails && next.touristClientDetails) {
    cmp('applicant_details', 'touristClientDetails.inviterName', 'Inviter Name', prev.touristClientDetails.inviterName, next.touristClientDetails.inviterName);
    cmp('applicant_details', 'touristClientDetails.permanentAddress', 'Permanent Address', prev.touristClientDetails.permanentAddress, next.touristClientDetails.permanentAddress);
    const pApps = prev.touristClientDetails.applicants || [];
    const nApps = next.touristClientDetails.applicants || [];
    const pStr = pApps.map((a) => `${a.fullName} (${a.passportNumber})`).join('; ');
    const nStr = nApps.map((a) => `${a.fullName} (${a.passportNumber})`).join('; ');
    cmp('applicant_details', 'touristClientDetails.applicants', 'Tourist Applicants', pStr, nStr);
  }

  const annexKeys = [
    ['immovableProperties', 'annexure_1', 'Annexure I (Properties)'],
    ['bankBalances', 'annexure_2', 'Annexure II (Bank Balances)'],
    ['annualIncomes', 'annexure_3', 'Annexure III (Annual Income)'],
    ['educationLoans', 'annexure_4', 'Annexure IV (Education Loans)'],
    ['familySavings', 'annexure_5', 'Annexure V (Family Savings)'],
  ] as const;

  for (const [key, sec, lbl] of annexKeys) {
    const pRows = (prev.annexures?.[key] || []) as Array<{ amountINR?: number }>;
    const nRows = (next.annexures?.[key] || []) as Array<{ amountINR?: number }>;
    if (JSON.stringify(pRows) !== JSON.stringify(nRows)) {
      const sumDec = (rows: Array<{ amountINR?: number }>) =>
        rows
          .reduce((acc, r) => acc.plus(new Decimal(r.amountINR || 0)), new Decimal(0))
          .toFixed(2);
      cmp(
        sec,
        `annexures.${key}`,
        lbl,
        `${pRows.length} row(s), INR ${sumDec(pRows)}`,
        `${nRows.length} row(s), INR ${sumDec(nRows)}`
      );
    }
  }

  if (JSON.stringify(prev.customNotes || []) !== JSON.stringify(next.customNotes || [])) {
    cmp(
      'certificate_notes',
      'customNotes',
      'Certificate Notes',
      (prev.customNotes || ['Default Statutory Notes']).join(' | '),
      (next.customNotes || ['Default Statutory Notes']).join(' | ')
    );
  }

  return changes;
}
