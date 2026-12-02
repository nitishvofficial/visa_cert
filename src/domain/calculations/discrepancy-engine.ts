/**
 * VisaCert Studio — Rounding Discrepancy Engine
 * Implements UNRES-ROUND-001, R-CUR-001, and SPEC-CALC-001 §3.
 */

import { Decimal } from 'decimal.js';
import type { RoundingDiscrepancyInfo } from '../types.ts';
import {
  validateAmountINR,
  validateExchangeRate,
  roundToTwoDecimals,
  convertInrToFcPrecision,
} from './currency-converter.ts';

export interface DiscrepancyCalculationInput {
  rowAmountsINR: Array<number | string | Decimal>;
  exchangeRateINR: number | string | Decimal;
  currencyCode: string;
  currencySymbol: string;
}

/**
 * Calculates the rounding discrepancy between:
 * 1. S_display = Sum of individually rounded 2-decimal foreign currency rows (Approach A)
 * 2. S_conv = Conversion of aggregate unrounded INR sum, then rounded to 2 decimals (Approach B)
 * 
 * Delta: Δ = |S_display - S_conv| computed with exact decimal arithmetic.
 * 
 * Adheres strictly to the Three-State Approval Model:
 * - hasDiscrepancy is true if Δ > 0, false if Δ == 0.
 * - accountingApprovalStatus is unconditionally 'unresolved'.
 * - certificateFinalEligibility is unconditionally 'provisional_only'.
 * Zero numerical discrepancy does NOT imply CA policy approval.
 */
export function calculateRoundingDiscrepancy(
  input: DiscrepancyCalculationInput
): RoundingDiscrepancyInfo {
  if (!input || typeof input !== 'object') {
    throw new Error('Input must be a valid DiscrepancyCalculationInput object.');
  }
  const { rowAmountsINR, exchangeRateINR, currencyCode, currencySymbol } = input;
  const rate = validateExchangeRate(exchangeRateINR);

  if (!currencyCode || typeof currencyCode !== 'string' || currencyCode.trim() === '') {
    throw new Error('Currency code must be a non-empty string.');
  }

  const symbol = typeof currencySymbol === 'string' ? currencySymbol : '';
  const rows = Array.isArray(rowAmountsINR) ? rowAmountsINR : [];

  let displayedRowsSumFC = new Decimal(0);
  let aggregateINR = new Decimal(0);

  // Compute each row using Decimal arithmetic
  for (const rawAmount of rows) {
    const rowINR = validateAmountINR(rawAmount);
    aggregateINR = aggregateINR.plus(rowINR);

    // Row FC rounded to 2 decimal places for display
    const rowPrecisionFC = rowINR.isZero() ? new Decimal(0) : rowINR.dividedBy(rate);
    const rowRoundedFC = roundToTwoDecimals(rowPrecisionFC);
    displayedRowsSumFC = displayedRowsSumFC.plus(rowRoundedFC);
  }

  // Aggregate converted total: Round_2( Sum(INR) / E ) per provisional Approach B
  const aggregatePrecisionFC = aggregateINR.isZero() ? new Decimal(0) : aggregateINR.dividedBy(rate);
  const convertedAggregateFC = roundToTwoDecimals(aggregatePrecisionFC);

  // Exact decimal difference Δ = |S_display - S_conv|
  const delta = displayedRowsSumFC.minus(convertedAggregateFC).abs();
  const hasDiscrepancy = delta.greaterThan(0);

  let warningMessage: string | undefined = undefined;

  if (hasDiscrepancy) {
    const formattedSdisplay = `${currencySymbol}${displayedRowsSumFC.toFixed(2)}`;
    const formattedSconv = `${currencySymbol}${convertedAggregateFC.toFixed(2)}`;
    const formattedDelta = `${currencySymbol}${delta.toFixed(2)} ${currencyCode.toUpperCase()}`.trim();

    warningMessage = `⚠️ [Pending CA Review: Subtotal Rounding Discrepancy Detected — The sum of displayed rows (${formattedSdisplay}) differs from the converted total (${formattedSconv}) by ${formattedDelta}. This provisional total requires CA accounting confirmation.]`;
  }

  return {
    hasDiscrepancy,
    displayedRowsSumFC: displayedRowsSumFC.toNumber(),
    convertedAggregateFC: convertedAggregateFC.toNumber(),
    discrepancyDeltaFC: delta.toNumber(),
    currencyCode: currencyCode.toUpperCase(),
    currencySymbol,
    accountingApprovalStatus: 'unresolved',
    certificateFinalEligibility: 'provisional_only',
    warningMessage,
  };
}
