# Project Bala — File Inventory & Module Guide

**Document ID:** `DOC-FILES-001`  
**Current Version:** `1.0.0` (Milestone 3 Baseline)  
**Last Updated:** 2026-10-17T23:54:00+05:30  

---

## 1. Domain Layer Modules (`src/domain/`)

### `src/domain/types.ts`
* **Path:** `e:\CA\src\domain\types.ts`
* **Responsibility:** Core TypeScript interfaces and types for financial annexures, summary tables, rounding discrepancies, and calculation inputs.
* **Important Exports:** `BaseAnnexureRow`, `AnnexureSummaryLine`, `RoundingDiscrepancyInfo`, `FinancialSummaryData`, `CurrencyConfig`, `AnnexureInputCollection`, `LoanReviewStatus`, `AccountingApprovalStatus`, `CertificateFinalEligibility`.
* **Dependencies:** None (Pure TypeScript).
* **Main Callers:** `currency-converter.ts`, `discrepancy-engine.ts`, `financial-aggregator.ts`.
* **Related Requirements:** `SPEC-DATA-001`, `SPEC-CALC-001`, `R-LOAN-001`, `UNRES-ROUND-001`.
* **Status:** **FROZEN BASELINE** (Milestone 1).

### `src/domain/calculations/currency-converter.ts`
* **Path:** `e:\CA\src\domain\calculations\currency-converter.ts`
* **Responsibility:** Multi-currency arithmetic, exchange rate validation, decimal precision division, half-up rounding, and currency formatting.
* **Important Exports:** `validateExchangeRate()`, `validateAmountINR()`, `convertInrToFcPrecision()`, `roundToTwoDecimals()`, `convertAndRoundInrToFc()`, `formatCurrency()`, `InvalidExchangeRateError`, `InvalidAmountError`.
* **Dependencies:** `decimal.js`.
* **Main Callers:** `discrepancy-engine.ts`, `financial-aggregator.ts`, `amount-to-words.ts`.
* **Related Requirements:** `SR-CALC-001`, `R-CUR-001`, `REC-PREC-001`.
* **Tests:** `tests/calculations.test.ts` (`TC-CALC-01` to `TC-CALC-05`, Input Guards).
* **Status:** **FROZEN BASELINE** (Milestone 1).

### `src/domain/calculations/discrepancy-engine.ts`
* **Path:** `e:\CA\src\domain\calculations\discrepancy-engine.ts`
* **Responsibility:** Detects variances between Displayed Row Sum ($S_{\text{display}}$) and Converted Aggregate Total ($S_{\text{conv}}$) per `UNRES-ROUND-001`.
* **Important Exports:** `calculateRoundingDiscrepancy()`.
* **Dependencies:** `decimal.js`, `currency-converter.ts`, `types.ts`.
* **Main Callers:** `financial-aggregator.ts`.
* **Related Requirements:** `UNRES-ROUND-001`, `R-PDF-001`.
* **Tests:** `tests/calculations.test.ts` (`TC-CALC-06` to `TC-CALC-10`).
* **Status:** **FROZEN BASELINE** (Milestone 1).

### `src/domain/calculations/financial-aggregator.ts`
* **Path:** `e:\CA\src\domain\calculations\financial-aggregator.ts`
* **Responsibility:** Aggregates Confirmed Assets (I, II, V), segregates Annual Income (III), quarantines Education Loans (IV), and coordinates full financial summaries.
* **Important Exports:** `calculateAnnexureSubtotal()`, `aggregateFinancialSummary()`.
* **Dependencies:** `decimal.js`, `types.ts`, `currency-converter.ts`, `discrepancy-engine.ts`.
* **Main Callers:** Future summary table and certificate preview components.
* **Related Requirements:** `SR-SUM-001`, `R-INC-001`, `R-LOAN-001`, `UNRES-ROUND-001`.
* **Tests:** `tests/calculations.test.ts` (`TC-ACCT-01`, `TC-ACCT-02`).
* **Status:** **FROZEN BASELINE** (Milestone 1).

### `src/domain/calculations/index.ts`
* **Path:** `e:\CA\src\domain\calculations\index.ts`
* **Responsibility:** Barrel export exposing the complete calculation engine API surface.
* **Important Exports:** Re-exports from `currency-converter.ts`, `discrepancy-engine.ts`, and `financial-aggregator.ts`.
* **Status:** **FROZEN BASELINE** (Milestone 1).

### `src/domain/words/amount-to-words.ts`
* **Path:** `e:\CA\src\domain\words\amount-to-words.ts`
* **Responsibility:** Converts numeric decimal figures into formal statutory legal words with cents/pence. Supports USD, GBP, EUR, CAD, AUD, NZD, SGD, and INR.
* **Important Exports:** `amountToWords()`, `SUPPORTED_CURRENCY_WORDS_CONFIG`, `CurrencyWordsConfig`.
* **Dependencies:** `decimal.js`.
* **Main Callers:** Future certificate preview and PDF rendering generators.
* **Related Requirements:** `SR-REP-001`, `R-CUR-001`, `UNRES-WORD-001`.
* **Tests:** `tests/words.test.ts` (`TC-WORD-01` to `TC-WORD-05`, boundary tests).
* **Status:** **FROZEN BASELINE** (Milestone 2).

### `src/domain/words/index.ts`
* **Path:** `e:\CA\src\domain\words\index.ts`
* **Responsibility:** Barrel export for the amount-in-words module.
* **Status:** **FROZEN BASELINE** (Milestone 2).

### `src/domain/validation/schemas.ts`
* **Path:** `e:\CA\src\domain\validation\schemas.ts`
* **Responsibility:** Zod validation schemas for CA Details, Currency Config, Student Visa Client, and Tourist Visa Client models.
* **Important Exports:** `CADetailsSchema`, `CurrencyDetailsSchema`, `StudentVisaClientDetailsSchema`, `TouristVisaClientDetailsSchema`, `ClientDetailsSchema`, `TouristApplicantSchema`.
* **Dependencies:** `zod`.
* **Main Callers:** `wizard-context.tsx`, future form field validation hooks.
* **Related Requirements:** `SR-TAB-001` to `SR-TAB-003`, `R-APP-001`, `R-UDIN-001`.
* **Tests:** `tests/validation.test.ts` (Suite 5: 20 tests).
* **Status:** **FROZEN BASELINE** (Milestone 2).

### `src/domain/validation/index.ts`
* **Path:** `e:\CA\src\domain\validation\index.ts`
* **Responsibility:** Barrel export for domain validation schemas.
* **Status:** **FROZEN BASELINE** (Milestone 2).

---

## 2. State & Storage Modules (`src/state/`)

### `src/state/types.ts`
* **Path:** `e:\CA\src\state\types.ts`
* **Responsibility:** Data structures and types representing the wizard navigation state, draft session payload, storage statuses, financial annexure row definitions (Annexures I–V), and initial form fixtures.
* **Important Exports:** `WizardStep`, `CertificateType`, `StorageStatus`, `WizardDraftPayload`, `WizardState`, `ImmovablePropertyRow`, `BankBalanceRow`, `AnnualIncomeRow`, `EducationLoanRow`, `FamilySavingsRow`, `AnnexureData`, `INITIAL_CA_DETAILS`, `INITIAL_CURRENCY_DETAILS`, `INITIAL_STUDENT_CLIENT_DETAILS`, `INITIAL_TOURIST_CLIENT_DETAILS`, `INITIAL_ANNEXURES`, `INITIAL_SUMMARY`, `WIZARD_STEP_SEQUENCE`, `WIZARD_STEP_TITLES`.
* **Dependencies:** `domain/validation/schemas.ts`, `domain/types.ts`.
* **Main Callers:** `storage.ts`, `wizard-context.tsx`, `WizardShell.tsx`.
* **Related Requirements:** `SPEC-UI-001`, `R-STORE-001`, `SR-SUM-001`.
* **Status:** **Complete & Verified** (VisaCert Studio Milestone).

### `src/state/storage.ts`
* **Path:** `e:\CA\src\state\storage.ts`
* **Responsibility:** Pure sessionStorage adapter managing `'project_bala_draft'`. Provides graceful degradation for quota exceeded and storage disabled scenarios; defensive recovery for malformed JSON.
* **Important Exports:** `saveDraftToSessionStorage()`, `loadDraftFromSessionStorage()`, `clearDraftFromSessionStorage()`, `SESSION_STORAGE_KEY`, `STORAGE_WARNINGS`, `getSafeSessionStorage()`.
* **Dependencies:** `state/types.ts`.
* **Main Callers:** `wizard-context.tsx`.
* **Related Requirements:** `R-STORE-001`, `NFR-PRIV-001`.
* **Tests:** `tests/wizard-state.test.ts` (`TC-STORE-01` to `TC-STORE-05`).
* **Status:** **Complete & Verified** (Milestone 3).

### `src/state/wizard-context.tsx`
* **Path:** `e:\CA\src\state\wizard-context.tsx`
* **Responsibility:** React Context provider and custom hook managing active step transitions, Zod validation gates, draft auto-persistence, dynamic annexure additions/deletions/updates, reactive currency conversion, live financial summary aggregation via `aggregateFinancialSummary()`, and draft resets.
* **Important Exports:** `WizardProvider`, `useWizard()`, `WizardContextValue`.
* **Dependencies:** `react`, `state/types.ts`, `state/storage.ts`, `domain/validation/schemas.ts`, `domain/calculations/index.ts`.
* **Main Callers:** `App.tsx`, `WizardShell.tsx`.
* **Related Requirements:** `SR-CERT-001`, `SR-TAB-001`–`SR-TAB-003`, `SR-SUM-001`, `R-STORE-001`.
* **Tests:** `tests/wizard-state.test.ts`.
* **Status:** **Complete & Verified** (VisaCert Studio Milestone).

### `src/state/index.ts`
* **Path:** `e:\CA\src\state\index.ts`
* **Responsibility:** Barrel export for state and storage modules.
* **Status:** **Complete & Verified** (Milestone 3).

---

## 3. Presentation Layer & UI Components (`src/components/`, `src/`)

### `src/components/WizardShell.tsx`
* **Path:** `e:\CA\src\components\WizardShell.tsx`
* **Responsibility:** High-level view orchestrator for VisaCert Studio. Renders brand header, privacy/prototype badges, storage alerts, 7-step stepper navigation track, active step views (Guest access, certificate selection cards, CA details, currency, client details, dynamic annexures I–V tables, executive financial summary, and formal certificate preview sheet), and navigation controls (`Reset Draft`, `Back`, `Continue`).
* **Important Exports:** `WizardShell`.
* **Dependencies:** `react`, `state/wizard-context.tsx`, `state/types.ts`, `domain/words/index.ts`.
* **Main Callers:** `App.tsx`.
* **Related Requirements:** `SR-AUTH-001`, `SR-CERT-001`, `SR-TAB-001`–`SR-TAB-003`, `R-STORE-001`, `SR-SUM-001`, `R-INC-001`, `R-LOAN-001`.
* **Status:** **Complete & Verified** (VisaCert Studio Milestone).

### `src/index.css`
* **Path:** `e:\CA\src\index.css`
* **Responsibility:** VisaCert Studio Vanilla CSS design system. Defines Ivory canvas (`#faf9f5`), Deep Emerald (`#064e3b`) actions, charcoal text (`#1c1917`), subtle borders (`#e7e5e4`), restrained shadows, responsive data tables, radio selection cards, and print-ready `.cert-preview-sheet`.
* **Dependencies:** None.
* **Main Callers:** `main.tsx`.
* **Status:** **Complete & Verified** (VisaCert Studio Milestone).

### `src/App.tsx`
* **Path:** `e:\CA\src\App.tsx`
* **Responsibility:** Root application component wrapping `WizardShell` inside `WizardProvider`.
* **Dependencies:** `react`, `state/wizard-context.tsx`, `components/WizardShell.tsx`.
* **Main Callers:** `main.tsx`.
* **Status:** **Complete & Verified** (Milestone 3).

### `src/main.tsx`
* **Path:** `e:\CA\src\main.tsx`
* **Responsibility:** Browser entry point that mounts `App` to DOM element `#root`.
* **Dependencies:** `react`, `react-dom/client`, `App.tsx`, `index.css`.
* **Status:** **Complete & Verified** (Milestone 3).

### `src/vite-env.d.ts`
* **Path:** `e:\CA\src\vite-env.d.ts`
* **Responsibility:** Ambient TypeScript type reference for Vite client assets (`/// <reference types="vite/client" />`).
* **Status:** **Complete & Verified** (Milestone 3).

---

## 4. Root Configuration & Test Suites

* **[package.json](file:///e:/CA/package.json):** Project metadata, scripts (`dev`, `build`, `test`, `typecheck`), runtime dependencies (`decimal.js`, `react`, `react-dom`, `zod`), and dev dependencies (`vite`, `typescript`).
* **[tsconfig.json](file:///e:/CA/tsconfig.json):** Strict TypeScript compiler configuration targeting `ES2022`, `NodeNext` modules, `react-jsx`, and `noEmit: true`.
* **[vite.config.ts](file:///e:/CA/vite.config.ts):** Vite bundler configuration using `@vitejs/plugin-react`.
* **[index.html](file:///e:/CA/index.html):** HTML5 template with Inter font preloading and root mount point.
* **[tests/calculations.test.ts](file:///e:/CA/tests/calculations.test.ts):** 34 tests for currency conversion, rounding, discrepancies, and aggregators.
* **[tests/words.test.ts](file:///e:/CA/tests/words.test.ts):** 11 tests for amount-in-words translation.
* **[tests/validation.test.ts](file:///e:/CA/tests/validation.test.ts):** 20 tests for domain validation schemas.
* **[tests/wizard-state.test.ts](file:///e:/CA/tests/wizard-state.test.ts):** 10 tests for storage, recovery, navigation, and network privacy.
