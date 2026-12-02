/**
 * VisaCert Studio - Financial Certificate Generation Core Engine
 * Module: Amount-in-Words Generator (TASK-203, R-CUR-001, UNRES-WORD-001)
 *
 * Status: Owner-approved financial certificate implementation.
 * Converts numerical currency figures into formal statutory legal words with cents/pence.
 */

import { Decimal } from 'decimal.js';

export interface CurrencyWordsConfig {
  currencyCode: string;
  majorNamePlural: string;
  majorNameSingular: string;
  minorNamePlural: string;
  minorNameSingular: string;
  numberingSystem?: 'international' | 'indian';
}

/**
 * Standard currency major and minor unit definitions per Table 5.2 of financial-calculation-rules.md
 */
export const SUPPORTED_CURRENCY_WORDS_CONFIG: Record<string, CurrencyWordsConfig> = {
  USD: {
    currencyCode: 'USD',
    majorNamePlural: 'United States Dollars',
    majorNameSingular: 'United States Dollar',
    minorNamePlural: 'Cents',
    minorNameSingular: 'Cent',
    numberingSystem: 'international',
  },
  GBP: {
    currencyCode: 'GBP',
    majorNamePlural: 'British Pounds',
    majorNameSingular: 'British Pound',
    minorNamePlural: 'Pence',
    minorNameSingular: 'Penny',
    numberingSystem: 'international',
  },
  EUR: {
    currencyCode: 'EUR',
    majorNamePlural: 'Euros',
    majorNameSingular: 'Euro',
    minorNamePlural: 'Cents',
    minorNameSingular: 'Cent',
    numberingSystem: 'international',
  },
  CAD: {
    currencyCode: 'CAD',
    majorNamePlural: 'Canadian Dollars',
    majorNameSingular: 'Canadian Dollar',
    minorNamePlural: 'Cents',
    minorNameSingular: 'Cent',
    numberingSystem: 'international',
  },
  AUD: {
    currencyCode: 'AUD',
    majorNamePlural: 'Australian Dollars',
    majorNameSingular: 'Australian Dollar',
    minorNamePlural: 'Cents',
    minorNameSingular: 'Cent',
    numberingSystem: 'international',
  },
  NZD: {
    currencyCode: 'NZD',
    majorNamePlural: 'New Zealand Dollars',
    majorNameSingular: 'New Zealand Dollar',
    minorNamePlural: 'Cents',
    minorNameSingular: 'Cent',
    numberingSystem: 'international',
  },
  SGD: {
    currencyCode: 'SGD',
    majorNamePlural: 'Singapore Dollars',
    majorNameSingular: 'Singapore Dollar',
    minorNamePlural: 'Cents',
    minorNameSingular: 'Cent',
    numberingSystem: 'international',
  },
  INR: {
    currencyCode: 'INR',
    majorNamePlural: 'Indian Rupees',
    majorNameSingular: 'Indian Rupee',
    minorNamePlural: 'Paise',
    minorNameSingular: 'Paisa',
    numberingSystem: 'indian',
  },
};

const ONES: string[] = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const TENS: string[] = [
  '',
  '',
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighty',
  'Ninety',
];

const INTERNATIONAL_SCALES: string[] = [
  '',
  'Thousand',
  'Million',
  'Billion',
  'Trillion',
];

/**
 * Converts a number in [0, 999] into international English words.
 */
function convertThreeDigitGroup(num: number): string {
  if (num === 0) return '';
  const parts: string[] = [];

  const hundreds = Math.floor(num / 100);
  const remainder = num % 100;

  if (hundreds > 0) {
    parts.push(`${ONES[hundreds]} Hundred`);
  }

  if (remainder > 0) {
    if (remainder < 20) {
      parts.push(ONES[remainder]);
    } else {
      const tens = Math.floor(remainder / 10);
      const units = remainder % 10;
      if (units > 0) {
        parts.push(`${TENS[tens]}-${ONES[units]}`);
      } else {
        parts.push(TENS[tens]);
      }
    }
  }

  return parts.join(' ');
}

/**
 * Converts a non-negative integer string into International words (Hundreds, Thousands, Millions, Billions).
 */
function convertIntegerToInternationalWords(intStr: string): string {
  if (intStr === '0' || intStr === '') {
    return 'Zero';
  }

  // Pad left to multiple of 3
  let padded = intStr;
  while (padded.length % 3 !== 0) {
    padded = '0' + padded;
  }

  const groups: number[] = [];
  for (let i = 0; i < padded.length; i += 3) {
    groups.push(parseInt(padded.substring(i, i + 3), 10));
  }

  // groups[0] is most significant
  const totalGroups = groups.length;
  const parts: string[] = [];

  for (let i = 0; i < totalGroups; i++) {
    const val = groups[i];
    if (val > 0) {
      const scaleIndex = totalGroups - 1 - i;
      const groupWords = convertThreeDigitGroup(val);
      const scaleName = INTERNATIONAL_SCALES[scaleIndex] || '';
      if (scaleName) {
        parts.push(`${groupWords} ${scaleName}`);
      } else {
        parts.push(groupWords);
      }
    }
  }

  return parts.join(' ').trim();
}

/**
 * Converts a non-negative integer string into Indian numbering system words (Lakhs, Crores).
 */
function convertIntegerToIndianWords(intStr: string): string {
  if (intStr === '0' || intStr === '') {
    return 'Zero';
  }

  const num = new Decimal(intStr);
  if (num.isZero()) return 'Zero';

  // Indian groups: last 3 digits (hundreds), then pairs (thousands, lakhs, crores)
  const parts: string[] = [];

  const crore = num.dividedToIntegerBy(10000000);
  let rem = num.mod(10000000);

  if (!crore.isZero()) {
    parts.push(`${convertIntegerToIndianWords(crore.toString())} Crores`);
  }

  const lakh = rem.dividedToIntegerBy(100000);
  rem = rem.mod(100000);
  if (!lakh.isZero()) {
    parts.push(`${convertThreeDigitGroup(lakh.toNumber())} Lakhs`);
  }

  const thousand = rem.dividedToIntegerBy(1000);
  rem = rem.mod(1000);
  if (!thousand.isZero()) {
    parts.push(`${convertThreeDigitGroup(thousand.toNumber())} Thousand`);
  }

  if (!rem.isZero()) {
    parts.push(convertThreeDigitGroup(rem.toNumber()));
  }

  return parts.join(' ').trim();
}

/**
 * Converts a 2-digit number (0..99) into words for cents/pence.
 */
function convertTwoDigitGroup(num: number): string {
  if (num <= 0) return '';
  if (num < 20) {
    return ONES[num];
  }
  const tens = Math.floor(num / 10);
  const units = num % 10;
  if (units > 0) {
    return `${TENS[tens]}-${ONES[units]}`;
  }
  return TENS[tens];
}

/**
 * Formats an amount into formal international statutory words.
 *
 * @param amount Number, numeric string, or Decimal to convert
 * @param currencyCodeOrConfig 3-letter currency code (e.g. 'USD', 'GBP') or custom CurrencyWordsConfig
 * @returns Formal legal wording, e.g. "United States Dollars Seven Hundred Thirty-Seven Thousand Four Hundred Seventy-Three and Forty-Seven Cents only"
 */
export function amountToWords(
  amount: number | string | Decimal,
  currencyCodeOrConfig: string | CurrencyWordsConfig
): string {
  // 1. Resolve Currency Configuration
  let config: CurrencyWordsConfig;
  if (typeof currencyCodeOrConfig === 'string') {
    const code = currencyCodeOrConfig.trim().toUpperCase();
    config = SUPPORTED_CURRENCY_WORDS_CONFIG[code];
    if (!config) {
      throw new Error(`Unsupported currency code for amount-in-words: "${currencyCodeOrConfig}". Must be one of: ${Object.keys(SUPPORTED_CURRENCY_WORDS_CONFIG).join(', ')}`);
    }
  } else {
    config = currencyCodeOrConfig;
  }

  // 2. Validate Amount Input
  if (amount === undefined || amount === null) {
    throw new Error('Amount cannot be null or undefined');
  }

  let dec: Decimal;
  try {
    dec = new Decimal(amount);
  } catch {
    throw new Error(`Invalid numerical value for amount-in-words: ${String(amount)}`);
  }

  if (dec.isNaN() || !dec.isFinite()) {
    throw new Error(`Amount must be a finite real number, received: ${String(amount)}`);
  }

  if (dec.isNegative()) {
    throw new Error(`Amount cannot be negative for amount-in-words conversion: ${dec.toString()}`);
  }

  // 3. Round to 2 decimals using standard HALF-UP per financial-calculation-rules.md
  const rounded = dec.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const intPart = rounded.floor();
  const fracPart = rounded.minus(intPart).times(100).round().toNumber();

  // 4. Translate Integer Portion
  let intWords: string;
  if (config.numberingSystem === 'indian') {
    intWords = convertIntegerToIndianWords(intPart.toString());
  } else {
    intWords = convertIntegerToInternationalWords(intPart.toString());
  }

  // 5. Major Currency Label
  const majorLabel = config.majorNamePlural;

  // 6. Fractional Portion & Wording Assembly
  if (fracPart > 0) {
    const fracWords = convertTwoDigitGroup(fracPart);
    const minorLabel = fracPart === 1 ? config.minorNameSingular : config.minorNamePlural;

    return `${majorLabel} ${intWords} and ${fracWords} ${minorLabel} only`;
  }

  // Exactly zero cents
  return `${majorLabel} ${intWords} only`;
}
