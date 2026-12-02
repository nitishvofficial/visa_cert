# Project Bala — Technical Code Explanation & Beginner's Guide

**Document ID:** `DOC-CODE-001`  
**Current Version:** `1.0.0` (Milestone 3 Baseline)  
**Last Updated:** 2026-10-17T23:55:30+05:30  
**Target Audience:** Software Engineering Learners, Maintainers, Auditors  

---

## 1. Introduction: Learning Software Engineering through Project Bala

This guide walks through the actual TypeScript and React code powering Project Bala. Instead of treating code as a "black box", we break down **what each function does**, **why it was written that way**, and **how the pieces connect together**.

---

## 2. The Core Financial Calculation Engine (`src/domain/calculations/`)

### A. The Currency Conversion Utility (`currency-converter.ts`)

#### 1. Why we don't use standard JavaScript math (`0.1 + 0.2`)
In JavaScript:
```javascript
console.log(0.1 + 0.2); // Outputs: 0.30000000000000004
```
This happens because computers store numbers in base-2 (binary), not base-10 (decimal). For financial certificates, this microscopic error can turn $100,000.00 into $99,999.99 or $100,000.01.

To solve this, we use `Decimal.js`:
```typescript
import { Decimal } from 'decimal.js';

export function convertInrToFcPrecision(
  amountINR: number | string | Decimal,
  exchangeRateINR: number | string | Decimal
): Decimal {
  const dAmount = new Decimal(amountINR);
  const dRate = new Decimal(exchangeRateINR);
  return dAmount.dividedBy(dRate);
}
```
**How it works:**
- We convert the raw number or string into a `Decimal` instance.
- We divide using `.dividedBy(dRate)` which performs exact base-10 arithmetic without floating-point drift.
- We return a high-precision `Decimal` object without rounding yet, so that subsequent calculations do not accumulate premature rounding errors.

#### 2. Explicit Commercial Half-Up Rounding (`roundToTwoDecimals`)
In accounting, "half-up" rounding means if the third decimal place is 5 or greater, round up; otherwise, round down.
- `737473.465` $\rightarrow$ `737473.47`
- `737473.464` $\rightarrow$ `737473.46`

Here is our implementation:
```typescript
export function roundToTwoDecimals(
  value: Decimal | number | string
): number {
  const d = value instanceof Decimal ? value : new Decimal(value);
  if (d.isNaN() || !d.isFinite()) {
    throw new Error(`Cannot round invalid numeric value: ${String(value)}`);
  }
  return d.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
}
```
*Note on Negative Values:* Notice that `roundToTwoDecimals` is a pure mathematical helper. It accepts any real number (e.g., `-10.555` $\rightarrow$ `-10.56`). However, our financial domain boundaries (`validateAmountINR`) strictly prevent negative asset or income inputs from ever entering the calculation engine.

---

### B. The Rounding Discrepancy Engine (`discrepancy-engine.ts`)

#### The Problem: Sum of Rounded vs. Round of Sums
Imagine an annexure with 3 rows, with exchange rate $E = 84.50$:
1. Row 1: ₹100 $\rightarrow 100 / 84.50 = 1.1834 \rightarrow \$1.18$
2. Row 2: ₹100 $\rightarrow 100 / 84.50 = 1.1834 \rightarrow \$1.18$
3. Row 3: ₹100 $\rightarrow 100 / 84.50 = 1.1834 \rightarrow \$1.18$

- **Approach A (Sum of Displayed Rows):** $\$1.18 + \$1.18 + \$1.18 = \$3.54$
- **Approach B (Total INR converted then rounded):** ₹$300 / 84.50 = 3.5502 \rightarrow \$3.55$

Notice the 1-cent variance ($\$3.54$ vs $\$3.55$). If a visa officer manually adds up the numbers in the column, they get $\$3.54$. If they divide the total ₹300, they get $\$3.55$.

#### Our Defensive Code Solution
Instead of hiding this variance, our engine detects and flags it:
```typescript
const dDisp = new Decimal(displayedRowsSumFC);
const dConv = new Decimal(convertedAggregateFC);
const delta = dDisp.minus(dConv).abs().toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();

if (delta > 0) {
  return {
    hasDiscrepancy: true,
    displayedRowsSumFC,
    convertedAggregateFC,
    discrepancyDeltaFC: delta,
    accountingApprovalStatus: 'unresolved',
    certificateFinalEligibility: 'provisional_only',
    warningMessage: `⚠️ Notice: A rounding variance of ${currencySymbol}${delta.toFixed(2)} ${currencyCode} exists between the sum of displayed rows (${currencySymbol}${displayedRowsSumFC.toFixed(2)}) and the converted aggregate total (${currencySymbol}${convertedAggregateFC.toFixed(2)}).`
  };
}
```

---

## 3. Amount-in-Words Translation (`src/domain/words/amount-to-words.ts`)

### How it breaks down large numbers into words
In `Project Bala.pdf` Page 7, the benchmark sample requires:
`737473.47 USD` $\rightarrow$ `"United States Dollars Seven Hundred Thirty-Seven Thousand Four Hundred Seventy-Three and Forty-Seven Cents only"`.

#### The Step-by-Step Translation Logic:
1. **Decimal-safe integer and fraction split:**
   ```typescript
   const rounded = new Decimal(amount).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
   const intPart = rounded.floor(); // 737473
   const fracPart = rounded.minus(intPart).times(100).round().toNumber(); // 47
   ```
2. **Three-digit chunk grouping for integer:**
   `737473` is split into chunks of 3 digits from the right:
   - Group 1: `737` (Scale: "Thousand") $\rightarrow$ `"Seven Hundred Thirty-Seven Thousand"`
   - Group 0: `473` (Scale: "") $\rightarrow$ `"Four Hundred Seventy-Three"`
   Combined integer words: `"Seven Hundred Thirty-Seven Thousand Four Hundred Seventy-Three"`.
3. **Prefix Major Currency Unit:**
   `"United States Dollars "` + integer words.
4. **Append Cents / Pence:**
   If `fracPart > 0`, append `" and Forty-Seven Cents only"`.
   If `fracPart === 0`, append `" only"`.

---

## 4. State Machine & Storage Architecture (`src/state/`)

### A. The Storage Manager (`storage.ts`)

We protect user privacy using the browser's native `sessionStorage`:
```typescript
export function saveDraftToSessionStorage(
  draft: WizardDraftPayload,
  storage: Storage | null = getSafeSessionStorage()
): StorageOperationResult {
  if (!storage) {
    return { success: false, status: 'unavailable', warning: STORAGE_WARNINGS.UNAVAILABLE };
  }
  try {
    storage.setItem(SESSION_STORAGE_KEY, JSON.stringify(draft));
    return { success: true, status: 'available' };
  } catch (error: unknown) {
    // Gracefully handle storage quota or private-browsing restrictions
    return { success: false, status: 'quota_exceeded', warning: STORAGE_WARNINGS.QUOTA_EXCEEDED };
  }
}
```

### B. React Wizard Context (`wizard-context.tsx`)

The React Context provides global access to wizard state and actions:
```typescript
const [activeStep, setActiveStep] = useState<WizardStep>(...);

const goToNextStep = useCallback((): boolean => {
  // 1. Guard check: validate active step inputs with Zod
  const isValid = validateCurrentStep();
  if (!isValid) return false;

  // 2. Advance to next step in sequence
  const currentIndex = WIZARD_STEP_SEQUENCE.indexOf(activeStep);
  if (currentIndex < WIZARD_STEP_SEQUENCE.length - 1) {
    setActiveStep(WIZARD_STEP_SEQUENCE[currentIndex + 1]);
    return true;
  }
  return false;
}, [activeStep, validateCurrentStep]);
```

---

## 5. Common Debugging Tips

1. **"Validation errors block the Next button":**
   - Check the `stepErrors` object in React DevTools or inspection.
   - For Tab 1 (`ca_details`), make sure CA Name is $\ge 2$ characters, Date of Report is a valid date, and if `capacity === 'partner'`, that `firmRegistrationNumber` is not empty.
2. **"Corrupted sessionStorage in development":**
   - In browser DevTools $\rightarrow$ Application $\rightarrow$ Session Storage, clear the `'project_bala_draft'` key, or simply click the **"Clear Draft / Reset"** button in the UI shell.
3. **"TypeScript typecheck errors on CSS imports":**
   - Ensure `src/vite-env.d.ts` contains `/// <reference types="vite/client" />`.
