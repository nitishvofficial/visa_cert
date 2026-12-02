/**
 * Project Bala - Financial Certificate Generation Core Engine
 * Suite 2: Amount-in-Words Generator Tests (TC-WORD-01 to TC-WORD-05)
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { amountToWords, SUPPORTED_CURRENCY_WORDS_CONFIG } from '../src/domain/words/index.ts';

describe('Suite 2: Amount-in-Words Generation (TC-WORD)', () => {
  it('TC-WORD-01: Benchmark PDF Page 7 sample (737473.47 USD)', () => {
    const result = amountToWords(737473.47, 'USD');
    assert.equal(
      result,
      'United States Dollars Seven Hundred Thirty-Seven Thousand Four Hundred Seventy-Three and Forty-Seven Cents only'
    );
  });

  it('Verifies illustrative proposed value (160351.49 USD) alongside benchmark', () => {
    const result = amountToWords(160351.49, 'USD');
    assert.equal(
      result,
      'United States Dollars One Hundred Sixty Thousand Three Hundred Fifty-One and Forty-Nine Cents only'
    );
  });

  it('TC-WORD-02: Exact integer without cents (500000.00 USD)', () => {
    const result = amountToWords(500000.0, 'USD');
    assert.equal(result, 'United States Dollars Five Hundred Thousand only');
  });

  it('TC-WORD-03: Single-digit cents formatting (1234.05 EUR)', () => {
    const result = amountToWords(1234.05, 'EUR');
    assert.equal(
      result,
      'Euros One Thousand Two Hundred Thirty-Four and Five Cents only'
    );
  });

  it('TC-WORD-04: British currency with pence (250.50 GBP)', () => {
    const result = amountToWords(250.5, 'GBP');
    assert.equal(
      result,
      'British Pounds Two Hundred Fifty and Fifty Pence only'
    );
  });

  it('TC-WORD-05: Zero amount words (0.00 USD)', () => {
    const result = amountToWords(0, 'USD');
    assert.equal(result, 'United States Dollars Zero only');
  });

  it('Handles singular 1 minor unit (Cent, Penny, Paisa)', () => {
    assert.equal(
      amountToWords(0.01, 'USD'),
      'United States Dollars Zero and One Cent only'
    );
    assert.equal(
      amountToWords(100.01, 'GBP'),
      'British Pounds One Hundred and One Penny only'
    );
    assert.equal(
      amountToWords(50.01, 'INR'),
      'Indian Rupees Fifty and One Paisa only'
    );
  });

  it('Supports all mapped foreign currencies (CAD, AUD, NZD, SGD)', () => {
    assert.equal(
      amountToWords(100, 'CAD'),
      'Canadian Dollars One Hundred only'
    );
    assert.equal(
      amountToWords(1000, 'AUD'),
      'Australian Dollars One Thousand only'
    );
    assert.equal(
      amountToWords(2500.25, 'NZD'),
      'New Zealand Dollars Two Thousand Five Hundred and Twenty-Five Cents only'
    );
    assert.equal(
      amountToWords(50000, 'SGD'),
      'Singapore Dollars Fifty Thousand only'
    );
  });

  it('Supports Indian numbering system for INR (Lakhs, Crores)', () => {
    assert.equal(
      amountToWords(1500000, 'INR'),
      'Indian Rupees Fifteen Lakhs only'
    );
    assert.equal(
      amountToWords(1500000.5, 'INR'),
      'Indian Rupees Fifteen Lakhs and Fifty Paise only'
    );
    assert.equal(
      amountToWords(25000000, 'INR'),
      'Indian Rupees Two Crores Fifty Lakhs only'
    );
  });

  it('Applies 2-decimal half-up commercial rounding on fractional amounts', () => {
    // 737473.465 -> .47
    assert.equal(
      amountToWords(737473.465, 'USD'),
      'United States Dollars Seven Hundred Thirty-Seven Thousand Four Hundred Seventy-Three and Forty-Seven Cents only'
    );
    // 737473.464 -> .46
    assert.equal(
      amountToWords(737473.464, 'USD'),
      'United States Dollars Seven Hundred Thirty-Seven Thousand Four Hundred Seventy-Three and Forty-Six Cents only'
    );
  });

  it('Rejects invalid, negative, NaN, infinite, or unsupported inputs', () => {
    // Negative amounts
    assert.throws(() => amountToWords(-10, 'USD'), /cannot be negative/);
    assert.throws(() => amountToWords('-0.01', 'USD'), /cannot be negative/);

    // Non-finite
    assert.throws(() => amountToWords(NaN, 'USD'), /finite real number/);
    assert.throws(() => amountToWords(Infinity, 'USD'), /finite real number/);
    assert.throws(() => amountToWords(-Infinity, 'USD'), /finite real number/);

    // Malformed strings
    assert.throws(() => amountToWords('invalid_num', 'USD'), /Invalid numerical value/);

    // Unsupported currency
    assert.throws(() => amountToWords(100, 'XYZ'), /Unsupported currency code/);
  });
});
