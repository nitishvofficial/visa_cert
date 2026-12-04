/**
 * VisaCert Studio — Centralized Financial Calculation & Reconciliation Engine
 * Framework-independent pure TypeScript module using decimal.js exclusively.
 */

import { Decimal } from 'decimal.js';
import type {
  CurrencyConfig,
  EvidenceRecord,
  ExchangeRateMetadata,
  FinancialSummaryData,
  FinancialWarning,
} from '../types.ts';
import {
  convertAndRoundInrToFc,
  roundToTwoDecimals,
  validateAmountINR,
  validateExchangeRate,
} from './currency-converter.ts';
import { aggregateFinancialSummary } from './financial-aggregator.ts';
import { amountToWords } from '../words/amount-to-words.ts';

export interface DetailedAnnexureRowForEngine {
  id: string;
  amountINR: number;
  ownershipPercentage?: number;
  label?: string;
  secondaryLabel?: string;
  ownerName?: string;
}

export interface CentralEngineInput {
  certificateType: 'student_visa' | 'tourist_visa';
  isEducationLoanAvailed: boolean;
  currency: CurrencyConfig;
  exchangeRateMeta?: ExchangeRateMetadata;
  dateOfReport?: string;
  udin?: string;
  annexures: {
    immovableProperties: DetailedAnnexureRowForEngine[];
    bankBalances: DetailedAnnexureRowForEngine[];
    familySavings: DetailedAnnexureRowForEngine[];
    annualIncomes: DetailedAnnexureRowForEngine[];
    educationLoans: DetailedAnnexureRowForEngine[];
  };
  evidenceRecords?: EvidenceRecord[];
}

export interface AnnexureSubtotalResult {
  rawINR: number;
  effectiveINR: number;
  convertedFC: number;
  rowCount: number;
}

export interface CentralFinancialReport {
  summary: FinancialSummaryData;
  rowConvertedFC: Record<string, number>;
  rowEffectiveINR: Record<string, number>;
  perAnnexure: {
    immovableProperties: AnnexureSubtotalResult;
    bankBalances: AnnexureSubtotalResult;
    annualIncomes: AnnexureSubtotalResult;
    educationLoans: AnnexureSubtotalResult;
    familySavings: AnnexureSubtotalResult;
  };
  totalAssetsWords: string;
  annualIncomeWords: string;
  warnings: FinancialWarning[];
  blockingErrorCount: number;
}

/**
 * Computes effective INR contribution after applying ownership percentage (default 100%).
 * Rejects invalid percentages (< 0 or > 100) cleanly via Decimal arithmetic.
 */
export function calculateOwnershipAdjustedINR(
  amountINR: number | string | Decimal,
  ownershipPercentage: number | undefined = 100
): { effectiveINR: Decimal; isValidOwnership: boolean } {
  const base = validateAmountINR(amountINR);
  const pctNum = ownershipPercentage === undefined || ownershipPercentage === null ? 100 : Number(ownershipPercentage);

  if (!Number.isFinite(pctNum) || pctNum <= 0 || pctNum > 100) {
    return { effectiveINR: base, isValidOwnership: false };
  }

  if (pctNum === 100) {
    return { effectiveINR: base, isValidOwnership: true };
  }

  const adjusted = roundToTwoDecimals(
    base.times(new Decimal(pctNum)).dividedBy(100)
  );
  return { effectiveINR: adjusted, isValidOwnership: true };
}

/**
 * Pure centralized financial calculation and reconciliation engine.
 * Immutable input -> deterministic outputs.
 */
export function computeCentralFinancialReport(
  input: CentralEngineInput
): CentralFinancialReport {
  const warnings: FinancialWarning[] = [];
  let rate: Decimal;

  try {
    rate = validateExchangeRate(input.currency.exchangeRateINR);
  } catch {
    warnings.push({
      id: 'warn-invalid-rate',
      code: 'FX_INVALID_RATE',
      severity: 'blocking',
      category: 'exchange_rate',
      message: 'Exchange rate must be a finite number strictly greater than zero.',
    });
    rate = new Decimal(84.5);
  }

  const currencyCode = (input.currency.currencyCode || 'USD').trim().toUpperCase();
  const rowConvertedFC: Record<string, number> = {};
  const rowEffectiveINR: Record<string, number> = {};

  const processRows = (
    rows: DetailedAnnexureRowForEngine[],
    annexureRef: string,
    annexureKey:
      | 'immovableProperties'
      | 'bankBalances'
      | 'annualIncomes'
      | 'educationLoans'
      | 'familySavings',
    requireEvidence: boolean
  ): {
    adjustedInputs: Array<{ amountINR: number }>;
    subtotal: AnnexureSubtotalResult;
  } => {
    let rawSum = new Decimal(0);
    let effectiveSum = new Decimal(0);
    const seenFingerprints = new Map<string, string>();
    const adjustedInputs: Array<{ amountINR: number }> = [];

    for (const row of rows) {
      let validInr = new Decimal(0);
      try {
        validInr = validateAmountINR(row.amountINR);
      } catch {
        warnings.push({
          id: `warn-invalid-amt-${row.id}`,
          code: 'INVALID_AMOUNT',
          severity: 'blocking',
          category: 'invalid_amount',
          annexureRef,
          rowId: row.id,
          message: `${annexureRef}: Row "${row.label || row.id}" contains a negative or invalid INR amount.`,
        });
      }

      const { effectiveINR, isValidOwnership } = calculateOwnershipAdjustedINR(
        validInr,
        row.ownershipPercentage
      );

      if (!isValidOwnership) {
        warnings.push({
          id: `warn-ownership-range-${row.id}`,
          code: 'OWNERSHIP_OUT_OF_RANGE',
          severity: 'blocking',
          category: 'ownership',
          annexureRef,
          rowId: row.id,
          message: `${annexureRef}: Ownership percentage for "${row.label || row.id}" must be between 1% and 100%.`,
        });
      } else if (
        row.ownershipPercentage !== undefined &&
        row.ownershipPercentage < 100
      ) {
        warnings.push({
          id: `warn-ownership-partial-${row.id}`,
          code: 'PARTIAL_OWNERSHIP_SHARE',
          severity: 'info',
          category: 'ownership',
          annexureRef,
          rowId: row.id,
          message: `${annexureRef}: "${row.label || 'Entry'}" uses ${row.ownershipPercentage}% ownership share (effective ₹${effectiveINR.toFixed(2)}). Verify title deed / joint holding.`,
        });
      }

      if (row.ownerName && row.ownerName.includes('&') && (row.ownershipPercentage ?? 100) === 100) {
        warnings.push({
          id: `warn-joint-owner-${row.id}`,
          code: 'JOINT_OWNERSHIP_100PCT',
          severity: 'warning',
          category: 'ownership',
          annexureRef,
          rowId: row.id,
          message: `${annexureRef}: Held in joint names ("${row.ownerName}") with 100% allocation. Confirm whether co-owner share should be adjusted.`,
        });
      }

      if (validInr.isZero()) {
        warnings.push({
          id: `warn-zero-amt-${row.id}`,
          code: 'ZERO_AMOUNT_ROW',
          severity: 'warning',
          category: 'missing_value',
          annexureRef,
          rowId: row.id,
          message: `${annexureRef}: Row "${row.label || 'Untitled'}" has ₹0 valuation.`,
        });
      }

      if (!row.label || row.label.trim() === '') {
        warnings.push({
          id: `warn-missing-label-${row.id}`,
          code: 'MISSING_PARTICULARS',
          severity: 'warning',
          category: 'missing_value',
          annexureRef,
          rowId: row.id,
          message: `${annexureRef}: A financial row is missing particulars / description.`,
        });
      }

      // Duplicate entry detection
      const fingerprint = `${(row.label || '').trim().toLowerCase()}|${(row.secondaryLabel || '').trim().toLowerCase()}|${validInr.toFixed(2)}`;
      if (validInr.greaterThan(0) && row.label?.trim()) {
        const prev = seenFingerprints.get(fingerprint);
        if (prev) {
          warnings.push({
            id: `warn-dup-${row.id}`,
            code: 'POSSIBLE_DUPLICATE_ENTRY',
            severity: 'warning',
            category: 'duplicate',
            annexureRef,
            rowId: row.id,
            message: `${annexureRef}: Possible duplicate entry "${row.label}" for ₹${validInr.toFixed(2)}.`,
          });
        } else {
          seenFingerprints.set(fingerprint, row.id);
        }
      }

      // Evidence verification check
      if (requireEvidence && validInr.greaterThan(0) && input.evidenceRecords) {
        const linked = input.evidenceRecords.filter(
          (ev) => ev.annexureKey === annexureKey && ev.annexureRowId === row.id
        );
        if (linked.length === 0) {
          warnings.push({
            id: `warn-no-ev-${row.id}`,
            code: 'MISSING_EVIDENCE',
            severity: 'warning',
            category: 'missing_evidence',
            annexureRef,
            rowId: row.id,
            message: `${annexureRef}: Supporting document missing for "${row.label || row.id}".`,
          });
        } else if (linked.some((ev) => ev.verificationStatus === 'rejected')) {
          warnings.push({
            id: `warn-rej-ev-${row.id}`,
            code: 'REJECTED_EVIDENCE',
            severity: 'blocking',
            category: 'missing_evidence',
            annexureRef,
            rowId: row.id,
            message: `${annexureRef}: Attached evidence for "${row.label || row.id}" was rejected and requires replacement.`,
          });
        }
      }

      const effNum = effectiveINR.toNumber();
      rowEffectiveINR[row.id] = effNum;
      rowConvertedFC[row.id] = convertAndRoundInrToFc(effectiveINR, rate);

      rawSum = rawSum.plus(validInr);
      effectiveSum = effectiveSum.plus(effectiveINR);
      adjustedInputs.push({ amountINR: effNum });
    }

    const convertedFC = effectiveSum.isZero()
      ? 0
      : roundToTwoDecimals(effectiveSum.dividedBy(rate)).toNumber();

    return {
      adjustedInputs,
      subtotal: {
        rawINR: rawSum.toNumber(),
        effectiveINR: effectiveSum.toNumber(),
        convertedFC,
        rowCount: rows.length,
      },
    };
  };

  const propRes = processRows(
    input.annexures.immovableProperties,
    'Annexure I',
    'immovableProperties',
    true
  );
  const bankRes = processRows(
    input.annexures.bankBalances,
    'Annexure II',
    'bankBalances',
    true
  );
  const incRes = processRows(
    input.annexures.annualIncomes,
    'Annexure III',
    'annualIncomes',
    true
  );
  const loanRes =
    input.certificateType === 'student_visa' && input.isEducationLoanAvailed
      ? processRows(
          input.annexures.educationLoans,
          'Annexure IV',
          'educationLoans',
          true
        )
      : {
          adjustedInputs: [],
          subtotal: { rawINR: 0, effectiveINR: 0, convertedFC: 0, rowCount: 0 },
        };
  const savRes = processRows(
    input.annexures.familySavings,
    'Annexure V',
    'familySavings',
    true
  );

  const summary = aggregateFinancialSummary(
    {
      immovableProperties: propRes.adjustedInputs,
      bankBalances: bankRes.adjustedInputs,
      familySavings: savRes.adjustedInputs,
      annualIncomes: incRes.adjustedInputs,
      educationLoans: loanRes.adjustedInputs,
      isEducationLoanAvailed:
        input.certificateType === 'student_visa' && input.isEducationLoanAvailed,
    },
    {
      currencyCode,
      currencySymbol: input.currency.currencySymbol || '$',
      exchangeRateINR: rate.toNumber(),
    }
  );

  if (summary.totalAssetsINR <= 0) {
    warnings.push({
      id: 'warn-empty-networth',
      code: 'ZERO_NET_WORTH',
      severity: 'blocking',
      category: 'missing_value',
      message: 'Total confirmed assets (Annexures I + II + V) must be greater than ₹0 before CA approval.',
    });
  }

  if (summary.roundingDiscrepancy.hasDiscrepancy) {
    warnings.push({
      id: 'warn-rounding-discrepancy',
      code: 'UNRES_ROUND_001',
      severity: 'warning',
      category: 'rounding',
      message:
        summary.roundingDiscrepancy.warningMessage ||
        'Subtotal rounding discrepancy detected between row sum and converted aggregate.',
    });
  }

  if (input.certificateType === 'student_visa' && input.isEducationLoanAvailed) {
    warnings.push({
      id: 'warn-loan-quarantine',
      code: 'R_LOAN_001',
      severity: 'info',
      category: 'accounting_rule',
      annexureRef: 'Annexure IV',
      message:
        'Sanctioned Education Loan is quarantined under [Pending CA Review] and excluded from Net Worth assets.',
    });
  }

  if (input.exchangeRateMeta) {
    if (!input.exchangeRateMeta.source.trim()) {
      warnings.push({
        id: 'warn-fx-source',
        code: 'FX_SOURCE_MISSING',
        severity: 'warning',
        category: 'exchange_rate',
        message: 'Exchange rate source (e.g., RBI / SBI TT Buying Rate) should be documented for audit traceability.',
      });
    }
    if (!input.exchangeRateMeta.effectiveDate || isNaN(Date.parse(input.exchangeRateMeta.effectiveDate))) {
      warnings.push({
        id: 'warn-fx-date',
        code: 'FX_DATE_INVALID',
        severity: 'warning',
        category: 'exchange_rate',
        message: 'Exchange rate effective date is missing or invalid.',
      });
    } else if (
      input.dateOfReport &&
      !isNaN(Date.parse(input.dateOfReport)) &&
      input.exchangeRateMeta.effectiveDate > input.dateOfReport
    ) {
      warnings.push({
        id: 'warn-fx-date-after-report',
        code: 'FX_DATE_AFTER_REPORT_DATE',
        severity: 'warning',
        category: 'exchange_rate',
        message: `FX effective date (${input.exchangeRateMeta.effectiveDate}) is later than the Certificate Report Date (${input.dateOfReport}). Verify both dates — neither is altered automatically.`,
      });
    }
  }

  let totalAssetsWords = `${currencyCode} Zero only`;
  let annualIncomeWords = `${currencyCode} Zero only`;

  try {
    totalAssetsWords = amountToWords(summary.totalAssetsFC, currencyCode);
  } catch {
    warnings.push({
      id: 'warn-words-unsupported',
      code: 'UNSUPPORTED_WORDS_CURRENCY',
      severity: 'warning',
      category: 'exchange_rate',
      message: `Amount-in-words converter supports USD, GBP, EUR, CAD, AUD, NZD, SGD, INR; "${currencyCode}" uses fallback representation.`,
    });
    totalAssetsWords = `${currencyCode} ${summary.totalAssetsFC.toFixed(2)} only`;
  }

  try {
    annualIncomeWords = amountToWords(summary.annualIncomeFC, currencyCode);
  } catch {
    annualIncomeWords = `${currencyCode} ${summary.annualIncomeFC.toFixed(2)} only`;
  }

  const blockingErrorCount = warnings.filter((w) => w.severity === 'blocking').length;

  return {
    summary,
    rowConvertedFC,
    rowEffectiveINR,
    perAnnexure: {
      immovableProperties: propRes.subtotal,
      bankBalances: bankRes.subtotal,
      annualIncomes: incRes.subtotal,
      educationLoans: loanRes.subtotal,
      familySavings: savRes.subtotal,
    },
    totalAssetsWords,
    annualIncomeWords,
    warnings,
    blockingErrorCount,
  };
}
