# Project Bala — Testing Guide & Verification Ledger

**Document ID:** `DOC-TEST-001`  
**Current Version:** `1.0.0` (Milestone 3 Baseline)  
**Last Updated:** 2026-10-17T23:56:00+05:30  
**Active Test Result:** **75 tests passed, 0 failed, 0 skipped** (17 suites)  

---

## 1. Quick Command Reference

All commands must be run from the repository root (`e:\CA`):

| Action | Command | Purpose |
| :--- | :--- | :--- |
| **Install Dependencies** | `npm install` | Installs runtime and dev packages (`package.json`). |
| **Run Unit Tests** | `npm test` | Executes all test suites using Node.js native test runner. |
| **Run TypeScript Typecheck** | `npm run typecheck` | Checks compile-time types across all `.ts` and `.tsx` files (`tsc --noEmit`). |
| **Start Dev Server** | `npm run dev` | Launches local Vite development server on `http://localhost:3000`. |
| **Production Build** | `npm run build` | Bundles and optimizes assets into `dist/` directory. |
| **Preview Production Build** | `npm run preview` | Locally serves the optimized production bundle from `dist/`. |

---

## 2. Test Suite Inventory & Coverage

### Suite Summary Table

| Suite # | Test File | Test Area / Suite Name | Unique TCs / Count | Status | Execution Time |
| :---: | :--- | :--- | :---: | :---: | :---: |
| **1** | `tests/calculations.test.ts` | Currency Conversion & Precision | `TC-CALC-01` to `05` (7 tests) | **PASSED** | ~6.5ms |
| **1** | `tests/calculations.test.ts` | Input Validation & Error Guards | Domain boundary guards (16 tests) | **PASSED** | ~14.3ms |
| **1** | `tests/calculations.test.ts` | Rounding Discrepancy Engine | `TC-CALC-06` to `10` (5 tests) | **PASSED** | ~4.1ms |
| **3** | `tests/calculations.test.ts` | Accounting Boundaries & Summary | `TC-ACCT-01`, `02` (4 tests) | **PASSED** | ~1.7ms |
| **1** | `tests/calculations.test.ts` | Currency Formatting & Scale | High-net-worth scalability (2 tests) | **PASSED** | ~0.7ms |
| **2** | `tests/words.test.ts` | Amount-in-Words Generation | `TC-WORD-01` to `05` (11 tests) | **PASSED** | ~10.5ms |
| **5** | `tests/validation.test.ts` | Domain Validation Schemas | CADetails, Currency, Client (20 tests) | **PASSED** | ~19.2ms |
| **6** | `tests/wizard-state.test.ts` | Session Storage & State Machine | `TC-STORE-01` to `05` (10 tests) | **PASSED** | ~12.2ms |
| **Total** | **4 Test Files** | **Master Verification Baseline** | **75 Unique Tests** | **75 Passed** | **~321ms** |

---

## 3. Actual Test Run Output

*Executed Command:* `npm test`  
*Runner:* Node.js v24.x Native Test Runner (`node --test tests/**/*.test.ts`)

```
> project-bala@1.0.0 test
> node --test tests/**/*.test.ts

▶ Suite 1: Currency Conversion & Decimal Precision (TC-CALC-01 to TC-CALC-05)
  ✔ TC-CALC-01: Exact integer currency conversion (1.3ms)
  ✔ TC-CALC-02: Standard half-up 2-decimal rounding (0.2ms)
  ✔ TC-CALC-03: Non-standard exchange rate precision (GBP) (0.3ms)
  ✔ TC-CALC-04: Zero amount conversion (0.2ms)
  ✔ TC-CALC-05: Elimination of binary floating-point drift (REC-PREC-001) (0.6ms)
  ✔ Verifies explicit half-up boundary transitions (0.005 -> 0.01 vs 0.0049 -> 0.00) (0.3ms)
  ✔ Verifies roundToTwoDecimals accepts negative mathematical values, while domain boundaries reject negative amounts (0.7ms)
✔ Suite 1: Currency Conversion & Decimal Precision (TC-CALC-01 to TC-CALC-05) (6.6ms)

▶ Input Validation & Error Guards
  ✔ Rejects zero exchange rate with InvalidExchangeRateError (0.6ms)
  ✔ Rejects negative exchange rate with InvalidExchangeRateError (0.4ms)
  ✔ Rejects NaN / non-numeric exchange rate (0.7ms)
  ✔ Rejects positive and negative infinity for exchange rate (0.3ms)
  ✔ Rejects undefined, null, or empty string exchange rate (0.2ms)
  ✔ Rejects negative INR amount with InvalidAmountError (0.2ms)
  ✔ Rejects NaN, positive infinity, and negative infinity for INR amount (0.2ms)
  ✔ Rejects malformed strings for INR amount (0.4ms)
  ✔ Defaults empty, null, or whitespace amount to 0 (0.1ms)
  ✔ roundToTwoDecimals rejects NaN, Infinity, and malformed strings (0.2ms)
  ✔ formatCurrency rejects missing or empty currency code (0.3ms)
  ✔ calculateRoundingDiscrepancy rejects invalid input object or missing currency code (0.4ms)
  ✔ calculateRoundingDiscrepancy safely handles undefined rowAmountsINR array (0.5ms)
  ✔ aggregateFinancialSummary rejects missing currency configuration or invalid code (0.4ms)
  ✔ aggregateFinancialSummary safely handles null annexures input (0.4ms)
  ✔ TC-ANNEX-03: Performance reactivity benchmark (< 16ms for 100 rows) (8.2ms)
✔ Input Validation & Error Guards (14.3ms)

▶ Suite 1: Rounding Discrepancy Engine (TC-CALC-06 to TC-CALC-10)
  ✔ TC-CALC-06: One-Cent Rounding Discrepancy in USD (0.6ms)
  ✔ TC-CALC-07: Zero Rounding Discrepancy in USD (0.3ms)
  ✔ TC-CALC-08: Multi-Cent Discrepancy in Alternate Currency (GBP) (0.3ms)
  ✔ TC-CALC-09: Larger Multi-Cent Cumulative Discrepancy in EUR (2.0ms)
  ✔ TC-CALC-10: Three-State Approval Independence Test (0.5ms)
✔ Suite 1: Rounding Discrepancy Engine (TC-CALC-06 to TC-CALC-10) (4.1ms)

▶ Suite 3: Accounting Boundaries & Summary Aggregator (TC-ACCT-01, TC-ACCT-02)
  ✔ TC-ACCT-01: Annual income is strictly segregated and excluded from Net Worth (R-INC-001) (0.6ms)
  ✔ TC-ACCT-02: Education loan is quarantined and excluded from Confirmed Assets (R-LOAN-001) (0.3ms)
  ✔ Omits education loan when isEducationLoanAvailed is false (0.3ms)
  ✔ Handles completely empty annexures gracefully without errors or NaN (0.2ms)
✔ Suite 3: Accounting Boundaries & Summary Aggregator (TC-ACCT-01, TC-ACCT-02) (1.7ms)

▶ Dynamic Currency Formatting & High-Precision Scalability
  ✔ Formats foreign currency values with commas, 2 decimals, and symbol/code (0.3ms)
  ✔ Calculates massive high-net-worth valuations without floating-point overflow (0.3ms)
✔ Dynamic Currency Formatting & High-Precision Scalability (0.7ms)

▶ Suite 5: Domain Validation Schemas
  ▶ CADetailsSchema Validation (6 tests passed)
  ▶ CurrencyDetailsSchema Validation (3 tests passed)
  ▶ StudentVisaClientDetailsSchema Validation (3 tests passed)
  ▶ TouristVisaClientDetailsSchema Validation (R-APP-001) (5 tests passed)
  ▶ ClientDetailsSchema Discriminated Union (3 tests passed)
✔ Suite 5: Domain Validation Schemas (19.2ms)

▶ Suite 6: Wizard State Machine & Session Storage
  ▶ Draft Storage & Restoration (TC-STORE-01, TC-STORE-02) (2 tests passed)
  ▶ Defensive Storage & Fault Tolerance (TC-STORE-04) (3 tests passed)
  ▶ State Navigation & Data Separation (3 tests passed)
  ▶ Privacy & Network Isolation (TC-STORE-05, NFR-PRIV-001) (2 tests passed)
✔ Suite 6: Wizard State Machine & Session Storage (12.3ms)

▶ Suite 2: Amount-in-Words Generation (TC-WORD)
  ✔ TC-WORD-01: Benchmark PDF Page 7 sample (737473.47 USD)
  ✔ Verifies illustrative proposed value (160351.49 USD) alongside benchmark
  ✔ TC-WORD-02: Exact integer without cents (500000.00 USD)
  ✔ TC-WORD-03: Single-digit cents formatting (1234.05 EUR)
  ✔ TC-WORD-04: British currency with pence (250.50 GBP)
  ✔ TC-WORD-05: Zero amount words (0.00 USD)
  ✔ Handles singular 1 minor unit (Cent, Penny, Paisa)
  ✔ Supports all mapped foreign currencies (CAD, AUD, NZD, SGD)
  ✔ Supports Indian numbering system for INR (Lakhs, Crores)
  ✔ Applies 2-decimal half-up commercial rounding on fractional amounts
  ✔ Rejects invalid, negative, NaN, infinite, or unsupported inputs
✔ Suite 2: Amount-in-Words Generation (TC-WORD) (10.5ms)

ℹ tests 75
ℹ suites 17
ℹ pass 75
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 321.5674
```

---

## 4. Known Limitations & Untested Behaviors

1. **Browser Interactive E2E Testing:** While unit tests cover the state machine and mock `sessionStorage` exhaustively, interactive browser testing in Chrome/Edge via automated subagent is planned for subsequent milestones once full form inputs are connected.
2. **PDF Vector Quality Testing:** `TC-PDF-01` through `TC-PDF-07` are planned for Milestone 6 and cannot be executed until the client-side vector PDF generator is implemented.
3. **Annexure Form Integration:** Dynamic row manipulation UI is scheduled for Milestone 4.

---

## 5. Current Verification & Feature Acceptance Rules

### Backend & Frontend Regression Commands
- **Backend `pytest`**: `backend\.venv\Scripts\python.exe -m pytest -v` (in `backend/`, 14 tests covering calculation Decimal parity, S3 SSE-S3 AES256, `redirect_to` allowlist, callback token validation, UDIN mandatory final-export enforcement, and manual FX audit/recalculation).
- **Frontend Unit Suites (`npm test`)**: `106 passed, 0 failed` across 22 suites, including `tests/supabase-auth-callback.test.ts` (Suite 11) and `tests/product-features.test.ts` (Suite 12).
- **Typecheck & Build**: `npm run typecheck` (`tsc --noEmit`) and `npm run build` (`vite build`).

### Functional & Validation Rules Enforced
1. **UDIN Mandatory at Final Export Only**:
   - Draft saving and Draft PDF preview/export (`_DRAFT.pdf`) remain permitted with an empty UDIN.
   - Final certificate export (`POST /api/certificates/{id}/finalize` + `_FINAL.pdf`) requires CA approval and a valid 18-character ICAI UDIN (`^[0-9]{8}[A-Z0-9]{10}$`; syntax checked only, never claimed ICAI API verified). Empty UDIN raises `"UDIN is mandatory for final certificate export."` on both frontend and backend; crafting `status="generated"` / `isFinalized=true` in `PUT /api/certificates/{id}` without approval + UDIN is rejected `400`.
2. **Manual Exchange-Rate Entry**:
   - Manual rates validate via `decimal.js` (`> 0` finite decimal) in frontend and Python `Decimal` in backend, label source as `"Manual Entry"` alongside currency and effective date, and persist in PostgreSQL + certificate snapshots. Changing rates when financial rows exist requires explicit confirmation and records `UPDATE_EXCHANGE_RATE` audit events. Reference rates never overwrite manual rates.
3. **Local UTF-8 `.txt` Structured Import**:
   - Accepts UTF-8 `.txt` files (`<= 2 MB`), validates with the same Zod/backend schemas as manual entries, enforces a preview/edit/accept/reject workflow before inserting, flags missing/ambiguous/duplicate fields without inventing account numbers or ownership shares, and marks accepted rows `txt_import_unverified` (never treated as verified bank statements or evidence).

