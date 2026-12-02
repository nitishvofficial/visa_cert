/**
 * VisaCert Studio — Currency Conversion Engine
 * Implements R-CUR-001, REC-PREC-001, and SPEC-CALC-001.
 */

import { Decimal } from 'decimal.js';

// Configure Decimal with high internal precision (30 decimal places) and commercial half-up rounding
Decimal.set({ precision: 30, rounding: Decimal.ROUND_HALF_UP });

export class InvalidExchangeRateError extends Error {
  constructor(message: string = 'Exchange rate must be a finite number strictly greater than zero.') {
    super(message);
    this.name = 'InvalidExchangeRateError';
  }
}

export class InvalidAmountError extends Error {
  constructor(message: string = 'Amount in INR must be a non-negative finite number.') {
    super(message);
    this.name = 'InvalidAmountError';
  }
}

/**
 * Validates and converts an exchange rate input to Decimal.
 * Rejects undefined, null, zero, negative, NaN, non-numeric, or infinite exchange rates.
 */
export function validateExchangeRate(exchangeRateINR: number | string | Decimal | undefined | null): Decimal {
  if (exchangeRateINR === undefined || exchangeRateINR === null || (typeof exchangeRateINR === 'string' && exchangeRateINR.trim() === '')) {
    throw new InvalidExchangeRateError('Exchange rate must be provided.');
  }
  try {
    const rate = exchangeRateINR instanceof Decimal ? exchangeRateINR : new Decimal(exchangeRateINR);
    if (!rate.isFinite() || rate.isNaN() || rate.lessThanOrEqualTo(0)) {
      throw new InvalidExchangeRateError(`Invalid exchange rate: ${exchangeRateINR}. Must be a finite number > 0.`);
    }
    return rate;
  } catch (err) {
    if (err instanceof InvalidExchangeRateError) throw err;
    throw new InvalidExchangeRateError(`Invalid exchange rate format: ${exchangeRateINR}.`);
  }
}

/**
 * Validates and converts an INR amount input to Decimal.
 * Rejects negative, NaN, positive/negative infinity, or malformed strings.
 * Empty, null, or undefined input defaults to 0.
 */
export function validateAmountINR(amountINR: number | string | Decimal | undefined | null): Decimal {
  if (amountINR === undefined || amountINR === null || (typeof amountINR === 'string' && amountINR.trim() === '')) {
    return new Decimal(0);
  }
  try {
    const amount = amountINR instanceof Decimal ? amountINR : new Decimal(amountINR);
    if (!amount.isFinite() || amount.isNaN() || amount.lessThan(0)) {
      throw new InvalidAmountError(`Invalid amount in INR: ${amountINR}. Cannot be negative, infinite, or NaN.`);
    }
    return amount;
  } catch (err) {
    if (err instanceof InvalidAmountError) throw err;
    throw new InvalidAmountError(`Invalid amount format in INR: ${amountINR}.`);
  }
}

/**
 * Converts an INR amount to Foreign Currency with high precision.
 * Formula: Amount_FC = Amount_INR / ExchangeRate
 * Does NOT round prematurely to preserve mathematical fidelity.
 */
export function convertInrToFcPrecision(
  amountINR: number | string | Decimal | undefined | null,
  exchangeRateINR: number | string | Decimal
): Decimal {
  const amount = validateAmountINR(amountINR);
  const rate = validateExchangeRate(exchangeRateINR);
  if (amount.isZero()) {
    return new Decimal(0);
  }
  return amount.dividedBy(rate);
}

/**
 * Explicitly rounds any Decimal or numeric value to exactly two decimal places
 * using standard Half-Up Commercial Rounding (0.005 -> 0.01, -0.005 -> -0.01).
 * 
 * Mathematical Scope:
 * Accepts any finite real number (positive, zero, or negative) as a pure mathematical utility.
 * Domain Boundary Note:
 * Non-negative constraints for financial assets, incomes, and loans are strictly enforced at
 * the financial domain boundaries (via `validateAmountINR` and `calculateAnnexureSubtotal`),
 * keeping mathematical rounding cleanly decoupled from asset domain business rules.
 */
export function roundToTwoDecimals(value: Decimal | number | string | undefined | null): Decimal {
  if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) {
    return new Decimal(0);
  }
  try {
    const dec = value instanceof Decimal ? value : new Decimal(value);
    if (!dec.isFinite() || dec.isNaN()) {
      throw new InvalidAmountError(`Cannot round non-finite or NaN value: ${value}.`);
    }
    return dec.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  } catch (err) {
    if (err instanceof InvalidAmountError) throw err;
    throw new InvalidAmountError(`Invalid number format for rounding: ${value}.`);
  }
}

/**
 * Converts INR to Foreign Currency and applies 2-decimal half-up rounding.
 * Used for individual row display in financial annexures.
 */
export function convertAndRoundInrToFc(
  amountINR: number | string | Decimal | undefined | null,
  exchangeRateINR: number | string | Decimal
): number {
  const precisionFC = convertInrToFcPrecision(amountINR, exchangeRateINR);
  return roundToTwoDecimals(precisionFC).toNumber();
}

/**
 * Formats a currency amount into a standardized string with commas, two decimals,
 * currency symbol, and currency code (e.g., "$3,550.29 USD" or "£7,125.90 GBP").
 */
export function formatCurrency(
  amount: Decimal | number | string | undefined | null,
  currencyCode: string,
  currencySymbol: string = ''
): string {
  if (!currencyCode || typeof currencyCode !== 'string' || currencyCode.trim() === '') {
    throw new Error('Currency code must be a non-empty string.');
  }
  const dec = roundToTwoDecimals(amount);
  const symbol = typeof currencySymbol === 'string' ? currencySymbol : '';
  const formattedNumber = dec.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${symbol}${formattedNumber} ${currencyCode.trim().toUpperCase()}`.trim();
}
