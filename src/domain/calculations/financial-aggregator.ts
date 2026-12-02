/**
 * VisaCert Studio — Financial Summary Aggregator
 * Implements SR-SUM-001, R-INC-001, R-LOAN-001, UNRES-ROUND-001, and SPEC-CALC-001 §4.
 */

import { Decimal } from 'decimal.js';
import type {
  AnnexureInputCollection,
  AnnexureSummaryLine,
  CurrencyConfig,
  FinancialSummaryData,
} from '../types.ts';
import {
  validateAmountINR,
  validateExchangeRate,
  roundToTwoDecimals,
} from './currency-converter.ts';
import { calculateRoundingDiscrepancy } from './discrepancy-engine.ts';

/**
 * Calculates subtotals for an annexure array of INR amounts.
 * Returns exact unrounded INR sum and converted FC subtotal (Approach B).
 */
export function calculateAnnexureSubtotal(
  rows: Array<{ amountINR: number | string | Decimal }> | undefined | null,
  exchangeRateINR: number | string | Decimal
): { subtotalINR: Decimal; subtotalFC: Decimal } {
  const rate = validateExchangeRate(exchangeRateINR);
  let totalINR = new Decimal(0);

  if (rows && Array.isArray(rows)) {
    for (const row of rows) {
      if (row && typeof row === 'object') {
        const inr = validateAmountINR(row.amountINR);
        totalINR = totalINR.plus(inr);
      }
    }
  }

  const subtotalFC = totalINR.isZero()
    ? new Decimal(0)
    : roundToTwoDecimals(totalINR.dividedBy(rate));

  return { subtotalINR: totalINR, subtotalFC };
}

/**
 * Aggregates all financial annexures into an executive summary.
 * 
 * Strict Accounting Boundaries Enforced:
 * 1. Confirmed Assets (Net Worth) = Annexure I (Property) + Annexure II (Bank) + Annexure V (Savings).
 * 2. Annual Family Income (Annexure III) is STRICTLY SEGREGATED and never added to Assets (R-INC-001).
 * 3. Education Loans (Annexure IV) are QUARANTINED behind 'pending_ca_review' and never added or deducted from Assets (R-LOAN-001).
 * 4. Subtotal Rounding Discrepancy is tracked across confirmed assets with Three-State Independence (UNRES-ROUND-001).
 */
export function aggregateFinancialSummary(
  annexures: AnnexureInputCollection | undefined | null,
  currency: CurrencyConfig
): FinancialSummaryData {
  if (!currency || typeof currency !== 'object') {
    throw new Error('Currency configuration must be provided.');
  }

  const rate = validateExchangeRate(currency.exchangeRateINR);

  if (!currency.currencyCode || typeof currency.currencyCode !== 'string' || currency.currencyCode.trim() === '') {
    throw new Error('Currency code must be a non-empty string.');
  }

  const currencyCode = currency.currencyCode.trim().toUpperCase();
  const currencySymbol = typeof currency.currencySymbol === 'string' ? currency.currencySymbol : '';

  const safeAnnexures: AnnexureInputCollection = annexures || {
    immovableProperties: [],
    bankBalances: [],
    familySavings: [],
    annualIncomes: [],
  };

  // 1. Subtotal each confirmed asset annexure
  const immovable = calculateAnnexureSubtotal(safeAnnexures.immovableProperties, rate);
  const bank = calculateAnnexureSubtotal(safeAnnexures.bankBalances, rate);
  const savings = calculateAnnexureSubtotal(safeAnnexures.familySavings, rate);

  // 2. Confirmed Asset Aggregation (Net Worth)
  const totalAssetsINR = immovable.subtotalINR
    .plus(bank.subtotalINR)
    .plus(savings.subtotalINR);

  // Approach B provisional conversion of total confirmed assets
  const totalAssetsFC = totalAssetsINR.isZero()
    ? new Decimal(0)
    : roundToTwoDecimals(totalAssetsINR.dividedBy(rate));

  // 3. Annual Income Subtotal (R-INC-001: P&L item, NEVER added to capital assets)
  const income = calculateAnnexureSubtotal(safeAnnexures.annualIncomes, rate);
  const annualIncomeINR = income.subtotalINR;
  const annualIncomeFC = income.subtotalFC;

  // 4. Education Loan Quarantine (R-LOAN-001: Conditional on loan availed)
  let loanTotalINR = new Decimal(0);
  let loanTotalFC = new Decimal(0);

  if (safeAnnexures.isEducationLoanAvailed && safeAnnexures.educationLoans && safeAnnexures.educationLoans.length > 0) {
    const loan = calculateAnnexureSubtotal(safeAnnexures.educationLoans, rate);
    loanTotalINR = loan.subtotalINR;
    loanTotalFC = loan.subtotalFC;
  }

  // 5. Gather all individual confirmed asset rows for rounding discrepancy calculation
  const allConfirmedAssetRowAmountsINR: number[] = [];

  const addRows = (rows?: Array<{ amountINR: number }>) => {
    if (rows && Array.isArray(rows)) {
      for (const r of rows) {
        allConfirmedAssetRowAmountsINR.push(r.amountINR);
      }
    }
  };

  addRows(safeAnnexures.immovableProperties);
  addRows(safeAnnexures.bankBalances);
  addRows(safeAnnexures.familySavings);

  const roundingDiscrepancy = calculateRoundingDiscrepancy({
    rowAmountsINR: allConfirmedAssetRowAmountsINR,
    exchangeRateINR: rate,
    currencyCode,
    currencySymbol,
  });

  // 6. Build summary table lines
  const summaryLines: AnnexureSummaryLine[] = [
    {
      slNo: 1,
      sourceOfFunds: 'Family Immovable Property',
      amountINR: immovable.subtotalINR.toNumber(),
      amountFC: immovable.subtotalFC.toNumber(),
      referenceAnnexure: 'Annexure - I',
    },
    {
      slNo: 2,
      sourceOfFunds: 'Bank Balances (Liquid Funds)',
      amountINR: bank.subtotalINR.toNumber(),
      amountFC: bank.subtotalFC.toNumber(),
      referenceAnnexure: 'Annexure - II',
    },
    {
      slNo: 3,
      sourceOfFunds: 'Family Savings (Investments)',
      amountINR: savings.subtotalINR.toNumber(),
      amountFC: savings.subtotalFC.toNumber(),
      referenceAnnexure: 'Annexure - V',
    },
  ];

  return {
    summaryLines,
    totalAssetsINR: totalAssetsINR.toNumber(),
    totalAssetsFC: totalAssetsFC.toNumber(),
    loanTotalINR: loanTotalINR.toNumber(),
    loanTotalFC: loanTotalFC.toNumber(),
    loanStatus: 'pending_ca_review',
    annualIncomeINR: annualIncomeINR.toNumber(),
    annualIncomeFC: annualIncomeFC.toNumber(),
    roundingDiscrepancy,
  };
}
