/**
 * Project Bala — Financial Calculation Engine Unit Tests
 * Verifies SPEC-CALC-001, SPEC-TEST-001 (Suites 1 & 3), and owner requirements.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Decimal } from 'decimal.js';

import {
  convertInrToFcPrecision,
  convertAndRoundInrToFc,
  roundToTwoDecimals,
  formatCurrency,
  validateAmountINR,
  validateExchangeRate,
  InvalidExchangeRateError,
  InvalidAmountError,
} from '../src/domain/calculations/currency-converter.ts';

import {
  calculateRoundingDiscrepancy,
} from '../src/domain/calculations/discrepancy-engine.ts';

import {
  aggregateFinancialSummary,
  calculateAnnexureSubtotal,
} from '../src/domain/calculations/financial-aggregator.ts';

describe('Suite 1: Currency Conversion & Decimal Precision (TC-CALC-01 to TC-CALC-05)', () => {
  it('TC-CALC-01: Exact integer currency conversion', () => {
    // ₹8,450,000 / 84.50 = 100,000.00 FC
    const fc = convertAndRoundInrToFc(8450000, 84.50);
    assert.equal(fc, 100000.00);
  });

  it('TC-CALC-02: Standard half-up 2-decimal rounding', () => {
    // Benchmark: ₹62,316,508.215 / 84.50 = 737,473.4699999... -> 737473.47
    const fc = convertAndRoundInrToFc('62316508.215', 84.50);
    assert.equal(fc, 737473.47);
  });

  it('TC-CALC-03: Non-standard exchange rate precision (GBP)', () => {
    // ₹100,000 / 105.25 = 950.11876... -> 950.12 GBP
    const fc = convertAndRoundInrToFc(100000, 105.25);
    assert.equal(fc, 950.12);
  });

  it('TC-CALC-04: Zero amount conversion', () => {
    const fc = convertAndRoundInrToFc(0, 84.50);
    assert.equal(fc, 0.00);
  });

  it('TC-CALC-05: Elimination of binary floating-point drift (REC-PREC-001)', () => {
    // In IEEE-754 binary math: 0.1 * 10 is often 0.9999999999999999
    // Decimal.js must preserve exact decimal addition
    let sum = new Decimal(0);
    for (let i = 0; i < 10; i++) {
      sum = sum.plus(new Decimal('0.10'));
    }
    assert.equal(sum.toNumber(), 1.00);
    assert.equal(sum.toFixed(2), '1.00');
  });

  it('Verifies explicit half-up boundary transitions (0.005 -> 0.01 vs 0.0049 -> 0.00)', () => {
    assert.equal(roundToTwoDecimals('100.005').toNumber(), 100.01);
    assert.equal(roundToTwoDecimals('100.0049').toNumber(), 100.00);
    assert.equal(roundToTwoDecimals('100.0050').toNumber(), 100.01);
    assert.equal(roundToTwoDecimals('100.015').toNumber(), 100.02);
  });

  it('Verifies roundToTwoDecimals accepts negative mathematical values, while domain boundaries reject negative amounts', () => {
    // Pure mathematical utility accepts negative numbers
    assert.equal(roundToTwoDecimals('-100.005').toNumber(), -100.01);
    assert.equal(roundToTwoDecimals('-10.555').toNumber(), -10.56);
    assert.equal(roundToTwoDecimals('-10.554').toNumber(), -10.55);

    // Financial domain boundary strictly rejects negative amounts
    assert.throws(() => validateAmountINR(-10.555), InvalidAmountError);
  });
});

describe('Input Validation & Error Guards', () => {
  it('Rejects zero exchange rate with InvalidExchangeRateError', () => {
    assert.throws(
      () => validateExchangeRate(0),
      InvalidExchangeRateError
    );
  });

  it('Rejects negative exchange rate with InvalidExchangeRateError', () => {
    assert.throws(
      () => validateExchangeRate(-84.50),
      InvalidExchangeRateError
    );
  });

  it('Rejects NaN / non-numeric exchange rate', () => {
    assert.throws(
      () => validateExchangeRate('not-a-number'),
      InvalidExchangeRateError
    );
    assert.throws(
      () => validateExchangeRate(NaN),
      InvalidExchangeRateError
    );
  });

  it('Rejects positive and negative infinity for exchange rate', () => {
    assert.throws(
      () => validateExchangeRate(Infinity),
      InvalidExchangeRateError
    );
    assert.throws(
      () => validateExchangeRate(-Infinity),
      InvalidExchangeRateError
    );
  });

  it('Rejects undefined, null, or empty string exchange rate', () => {
    assert.throws(
      () => validateExchangeRate(undefined),
      InvalidExchangeRateError
    );
    assert.throws(
      () => validateExchangeRate(null),
      InvalidExchangeRateError
    );
    assert.throws(
      () => validateExchangeRate(''),
      InvalidExchangeRateError
    );
    assert.throws(
      () => validateExchangeRate('   '),
      InvalidExchangeRateError
    );
  });

  it('Rejects negative INR amount with InvalidAmountError', () => {
    assert.throws(
      () => validateAmountINR(-5000),
      InvalidAmountError
    );
  });

  it('Rejects NaN, positive infinity, and negative infinity for INR amount', () => {
    assert.throws(
      () => validateAmountINR(NaN),
      InvalidAmountError
    );
    assert.throws(
      () => validateAmountINR(Infinity),
      InvalidAmountError
    );
    assert.throws(
      () => validateAmountINR(-Infinity),
      InvalidAmountError
    );
  });

  it('Rejects malformed strings for INR amount', () => {
    assert.throws(
      () => validateAmountINR('abc'),
      InvalidAmountError
    );
    assert.throws(
      () => validateAmountINR('$500'),
      InvalidAmountError
    );
  });

  it('Defaults empty, null, or whitespace amount to 0', () => {
    assert.equal(validateAmountINR(undefined).toNumber(), 0);
    assert.equal(validateAmountINR(null).toNumber(), 0);
    assert.equal(validateAmountINR('').toNumber(), 0);
    assert.equal(validateAmountINR('   ').toNumber(), 0);
  });

  it('roundToTwoDecimals rejects NaN, Infinity, and malformed strings', () => {
    assert.throws(() => roundToTwoDecimals(NaN), InvalidAmountError);
    assert.throws(() => roundToTwoDecimals(Infinity), InvalidAmountError);
    assert.throws(() => roundToTwoDecimals(-Infinity), InvalidAmountError);
    assert.throws(() => roundToTwoDecimals('bad-input'), InvalidAmountError);
  });

  it('formatCurrency rejects missing or empty currency code', () => {
    assert.throws(() => formatCurrency(100, ''), /Currency code must be a non-empty string/);
    assert.throws(() => formatCurrency(100, '   '), /Currency code must be a non-empty string/);
  });

  it('calculateRoundingDiscrepancy rejects invalid input object or missing currency code', () => {
    assert.throws(() => calculateRoundingDiscrepancy(null as any), /Input must be a valid DiscrepancyCalculationInput/);
    assert.throws(
      () => calculateRoundingDiscrepancy({
        rowAmountsINR: [1000],
        exchangeRateINR: 84.50,
        currencyCode: '',
        currencySymbol: '$',
      }),
      /Currency code must be a non-empty string/
    );
  });

  it('calculateRoundingDiscrepancy safely handles undefined rowAmountsINR array', () => {
    const result = calculateRoundingDiscrepancy({
      rowAmountsINR: undefined as any,
      exchangeRateINR: 84.50,
      currencyCode: 'USD',
      currencySymbol: '$',
    });
    assert.equal(result.hasDiscrepancy, false);
    assert.equal(result.displayedRowsSumFC, 0);
    assert.equal(result.convertedAggregateFC, 0);
    assert.equal(result.discrepancyDeltaFC, 0);
  });

  it('aggregateFinancialSummary rejects missing currency configuration or invalid code', () => {
    assert.throws(() => aggregateFinancialSummary(null, null as any), /Currency configuration must be provided/);
    assert.throws(
      () => aggregateFinancialSummary(null, { currencyCode: '', currencySymbol: '$', exchangeRateINR: 80 }),
      /Currency code must be a non-empty string/
    );
  });

  it('aggregateFinancialSummary safely handles null annexures input', () => {
    const summary = aggregateFinancialSummary(null, {
      currencyCode: 'USD',
      currencySymbol: '$',
      exchangeRateINR: 80,
    });
    assert.equal(summary.totalAssetsINR, 0);
    assert.equal(summary.totalAssetsFC, 0);
  });

  it('TC-ANNEX-03: Performance reactivity benchmark (< 16ms for 100 rows)', () => {
    const rows = Array.from({ length: 100 }, (_, i) => ({ amountINR: (i + 1) * 10000 }));
    const startTime = performance.now();
    const summary = aggregateFinancialSummary(
      {
        immovableProperties: rows,
        bankBalances: rows,
        familySavings: rows,
        annualIncomes: rows,
      },
      {
        currencyCode: 'USD',
        currencySymbol: '$',
        exchangeRateINR: 84.50,
      }
    );
    const duration = performance.now() - startTime;
    assert.ok(duration < 16, `Calculation took ${duration}ms, exceeding 16ms budget`);
    assert.ok(summary.totalAssetsFC > 0);
  });
});

describe('Suite 1: Rounding Discrepancy Engine (TC-CALC-06 to TC-CALC-10)', () => {
  it('TC-CALC-06: One-Cent Rounding Discrepancy in USD', () => {
    // 3 rows of ₹1,00,000 @ rate 84.50:
    // Row 1: ₹1,00,000 / 84.50 = 1183.43195... -> 1183.43
    // S_display = 1183.43 * 3 = 3550.29
    // S_conv = Round_2( 300,000 / 84.50 ) = Round_2( 3550.29585... ) = 3550.30
    // Δ = |3550.29 - 3550.30| = 0.01 USD
    const result = calculateRoundingDiscrepancy({
      rowAmountsINR: [100000, 100000, 100000],
      exchangeRateINR: 84.50,
      currencyCode: 'USD',
      currencySymbol: '$',
    });

    assert.equal(result.displayedRowsSumFC, 3550.29);
    assert.equal(result.convertedAggregateFC, 3550.30);
    assert.equal(result.discrepancyDeltaFC, 0.01);
    assert.equal(result.hasDiscrepancy, true);
    assert.equal(result.currencyCode, 'USD');
    assert.equal(result.currencySymbol, '$');
    assert.equal(result.accountingApprovalStatus, 'unresolved');
    assert.equal(result.certificateFinalEligibility, 'provisional_only');
    assert.ok(result.warningMessage);
    assert.match(result.warningMessage, /\$0\.01 USD/);
    assert.match(result.warningMessage, /\$3550\.29/);
    assert.match(result.warningMessage, /\$3550\.30/);
  });

  it('TC-CALC-07: Zero Rounding Discrepancy in USD', () => {
    // 2 rows of ₹84,500 @ rate 84.50:
    // Row 1: ₹84,500 / 84.50 = 1000.00
    // Row 2: ₹84,500 / 84.50 = 1000.00
    // S_display = 2000.00, S_conv = 2000.00, Δ = 0.00
    const result = calculateRoundingDiscrepancy({
      rowAmountsINR: [84500, 84500],
      exchangeRateINR: 84.50,
      currencyCode: 'USD',
      currencySymbol: '$',
    });

    assert.equal(result.displayedRowsSumFC, 2000.00);
    assert.equal(result.convertedAggregateFC, 2000.00);
    assert.equal(result.discrepancyDeltaFC, 0.00);
    assert.equal(result.hasDiscrepancy, false);
    assert.equal(result.warningMessage, undefined);
  });

  it('TC-CALC-08: Multi-Cent Discrepancy in Alternate Currency (GBP)', () => {
    // 5 rows of ₹150,000 @ rate 105.25:
    // Each row: 150000 / 105.25 = 1425.1781... -> 1425.18
    // S_display = 1425.18 * 5 = 7125.90
    // S_conv = Round_2( 750,000 / 105.25 ) = Round_2( 7125.8907... ) = 7125.89
    // Δ = 0.01 GBP
    const result = calculateRoundingDiscrepancy({
      rowAmountsINR: [150000, 150000, 150000, 150000, 150000],
      exchangeRateINR: 105.25,
      currencyCode: 'GBP',
      currencySymbol: '£',
    });

    assert.equal(result.displayedRowsSumFC, 7125.90);
    assert.equal(result.convertedAggregateFC, 7125.89);
    assert.equal(result.discrepancyDeltaFC, 0.01);
    assert.equal(result.hasDiscrepancy, true);
    assert.equal(result.currencyCode, 'GBP');
    assert.equal(result.currencySymbol, '£');
    assert.ok(result.warningMessage);
    assert.match(result.warningMessage, /£0\.01 GBP/);
  });

  it('TC-CALC-09: Larger Multi-Cent Cumulative Discrepancy in EUR', () => {
    // 12 rows of ₹75,000 @ rate 91.33:
    // Each row: 75000 / 91.33 = 821.1978... -> 821.20
    // S_display = 821.20 * 12 = 9854.40
    // S_conv = Round_2( 900,000 / 91.33 ) = Round_2( 9854.3742... ) = 9854.37 or 9854.38
    const result = calculateRoundingDiscrepancy({
      rowAmountsINR: Array(12).fill(75000),
      exchangeRateINR: 91.33,
      currencyCode: 'EUR',
      currencySymbol: '€',
    });

    assert.equal(result.displayedRowsSumFC, 9854.40);
    assert.equal(result.convertedAggregateFC, 9854.37);
    assert.equal(result.discrepancyDeltaFC, 0.03); // Multi-cent delta (0.03 EUR)
    assert.equal(result.hasDiscrepancy, true);
    assert.equal(result.currencyCode, 'EUR');
    assert.equal(result.currencySymbol, '€');
    assert.ok(result.warningMessage);
    assert.match(result.warningMessage, /€0\.03 EUR/);
  });

  it('TC-CALC-10: Three-State Approval Independence Test', () => {
    // When Δ = 0.00, verify:
    // 1. hasDiscrepancy is false
    // 2. BUT accountingApprovalStatus remains 'unresolved'
    // 3. AND certificateFinalEligibility remains 'provisional_only'
    const result = calculateRoundingDiscrepancy({
      rowAmountsINR: [84500, 84500],
      exchangeRateINR: 84.50,
      currencyCode: 'USD',
      currencySymbol: '$',
    });

    assert.equal(result.hasDiscrepancy, false);
    assert.equal(result.accountingApprovalStatus, 'unresolved');
    assert.equal(result.certificateFinalEligibility, 'provisional_only');
  });
});

describe('Suite 3: Accounting Boundaries & Summary Aggregator (TC-ACCT-01, TC-ACCT-02)', () => {
  it('TC-ACCT-01: Annual income is strictly segregated and excluded from Net Worth (R-INC-001)', () => {
    // Property: ₹50,00,000
    // Bank: ₹20,00,000
    // Savings: ₹10,00,000
    // Income: ₹15,00,000
    // Rate: 80.00
    const summary = aggregateFinancialSummary(
      {
        immovableProperties: [{ amountINR: 5000000 }],
        bankBalances: [{ amountINR: 2000000 }],
        familySavings: [{ amountINR: 1000000 }],
        annualIncomes: [{ amountINR: 1500000 }],
      },
      {
        currencyCode: 'USD',
        currencySymbol: '$',
        exchangeRateINR: 80.00,
      }
    );

    // Confirmed Assets = 50L + 20L + 10L = 80L INR -> $100,000.00 FC
    assert.equal(summary.totalAssetsINR, 8000000);
    assert.equal(summary.totalAssetsFC, 100000.00);

    // Annual Income = 15L INR -> $18,750.00 FC
    assert.equal(summary.annualIncomeINR, 1500000);
    assert.equal(summary.annualIncomeFC, 18750.00);

    // Strict Accounting Rule: Net Worth MUST NOT equal 80L + 15L = 95L
    assert.notEqual(summary.totalAssetsINR, 9500000);
    assert.notEqual(summary.totalAssetsFC, 118750.00);
  });

  it('TC-ACCT-02: Education loan is quarantined and excluded from Confirmed Assets (R-LOAN-001)', () => {
    // Property: ₹50,00,000
    // Bank: ₹20,00,000
    // Savings: ₹0
    // Loan: ₹25,00,000 with isEducationLoanAvailed = true
    // Rate: 80.00
    const summary = aggregateFinancialSummary(
      {
        immovableProperties: [{ amountINR: 5000000 }],
        bankBalances: [{ amountINR: 2000000 }],
        familySavings: [],
        annualIncomes: [],
        educationLoans: [{ amountINR: 2500000 }],
        isEducationLoanAvailed: true,
      },
      {
        currencyCode: 'USD',
        currencySymbol: '$',
        exchangeRateINR: 80.00,
      }
    );

    // Confirmed Assets = ₹70,00,000 INR -> $87,500.00 FC
    assert.equal(summary.totalAssetsINR, 7000000);
    assert.equal(summary.totalAssetsFC, 87500.00);

    // Quarantined Loan = ₹25,00,000 INR -> $31,250.00 FC
    assert.equal(summary.loanTotalINR, 2500000);
    assert.equal(summary.loanTotalFC, 31250.00);
    assert.equal(summary.loanStatus, 'pending_ca_review');

    // Confirmed Assets must NOT include the loan (neither added to 95L nor deducted to 45L)
    assert.notEqual(summary.totalAssetsINR, 9500000);
    assert.notEqual(summary.totalAssetsINR, 4500000);
  });

  it('Omits education loan when isEducationLoanAvailed is false', () => {
    const summary = aggregateFinancialSummary(
      {
        immovableProperties: [{ amountINR: 5000000 }],
        bankBalances: [],
        familySavings: [],
        annualIncomes: [],
        educationLoans: [{ amountINR: 2500000 }],
        isEducationLoanAvailed: false, // Loan not availed
      },
      {
        currencyCode: 'USD',
        currencySymbol: '$',
        exchangeRateINR: 80.00,
      }
    );

    assert.equal(summary.loanTotalINR, 0);
    assert.equal(summary.loanTotalFC, 0);
  });

  it('Handles completely empty annexures gracefully without errors or NaN', () => {
    const summary = aggregateFinancialSummary(
      {
        immovableProperties: [],
        bankBalances: [],
        familySavings: [],
        annualIncomes: [],
      },
      {
        currencyCode: 'USD',
        currencySymbol: '$',
        exchangeRateINR: 84.50,
      }
    );

    assert.equal(summary.totalAssetsINR, 0);
    assert.equal(summary.totalAssetsFC, 0);
    assert.equal(summary.annualIncomeINR, 0);
    assert.equal(summary.annualIncomeFC, 0);
    assert.equal(summary.roundingDiscrepancy.hasDiscrepancy, false);
    assert.equal(summary.roundingDiscrepancy.discrepancyDeltaFC, 0);
  });
});

describe('Dynamic Currency Formatting & High-Precision Scalability', () => {
  it('Formats foreign currency values with commas, 2 decimals, and symbol/code', () => {
    assert.equal(formatCurrency(3550.29, 'USD', '$'), '$3,550.29 USD');
    assert.equal(formatCurrency(7125.9, 'GBP', '£'), '£7,125.90 GBP');
    assert.equal(formatCurrency(9854.4, 'EUR', '€'), '€9,854.40 EUR');
    assert.equal(formatCurrency(0, 'USD', '$'), '$0.00 USD');
  });

  it('Calculates massive high-net-worth valuations without floating-point overflow', () => {
    // ₹100 Crore = 1,000,000,000 INR @ 84.50 = 11,834,319.53 FC
    const fc = convertAndRoundInrToFc('1000000000', '84.50');
    assert.equal(fc, 11834319.53);
    assert.equal(formatCurrency(fc, 'USD', '$'), '$11,834,319.53 USD');
  });
});

