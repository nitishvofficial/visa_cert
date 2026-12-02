# Project Bala — Engineering Changelog

**Document ID:** `DOC-CHANGE-001`  
**Current Version:** `1.0.0`  
**Last Updated:** 2026-10-17T23:56:30+05:30  

All entries document verified, executed engineering changes.

---

## [VisaCert Studio Redesign] — 2026-10-18
### Professional UI Redesign, Brand Identity & Dynamic Financial Annexures

#### Added & Upgraded
- **Provisional Brand Identity:** Established **VisaCert Studio** ("Financial Certificates, Clearly Prepared") across UI headers, page titles, and certificate watermarks, while preserving `project-bala` repository and package identifiers.
- **Ivory & Deep Emerald Design System:** Completely overhauled [src/index.css](file:///e:/CA/src/index.css) with an institutional, calm palette: Ivory canvas (`#faf9f5`), Deep Emerald actions (`#064e3b`), dark charcoal text (`#1c1917`), subtle neutral borders (`#e7e5e4`), responsive data tables, radio selection cards, and print-ready `.cert-preview-sheet`.
- **Dynamic Annexures I–V UI:** Implemented dynamic row additions, deletions, and real-time reactive currency conversions in [src/components/WizardShell.tsx](file:///e:/CA/src/components/WizardShell.tsx) and [src/state/wizard-context.tsx](file:///e:/CA/src/state/wizard-context.tsx).
- **Summary & Certificate Document Preview:** Built an executive financial summary table with income segregation (`R-INC-001`), loan quarantine (`R-LOAN-001`), rounding discrepancy notification (`UNRES-ROUND-001`), amount-in-words translation via `amountToWords()`, and an authentic formal certificate preview sheet with CA signature block and UDIN.
- **State Model Extension:** Extended [src/state/types.ts](file:///e:/CA/src/state/types.ts) with full annexure row interfaces (`ImmovablePropertyRow`, `BankBalanceRow`, etc.) and default fixtures.

#### Why Changed
- Elevate Project Bala from a raw engineering prototype into a polished, high-contrast, accessible financial SaaS application meeting professional CA practice standards.

#### Verification & Test Results
- `npm test`: **75 passed, 0 failed** across 17 suites (all tests green).
- `npm run typecheck`: **0 errors**.
- `npm run build`: Production bundle built cleanly (CSS 13.72 kB, JS 406.62 kB).
- Interactive browser verification completed across all 7 steps with screenshot and WebP recording saved.

---

## [Milestone 3] — 2026-10-17
### Application Foundation, Wizard State Machine & Session Storage

#### Added
- **Application Shell & UI:** Created [src/components/WizardShell.tsx](file:///e:/CA/src/components/WizardShell.tsx) with statutory header badges, stepper navigation bar, active step view, and navigation controls.
- **Vanilla CSS Design System:** Created [src/index.css](file:///e:/CA/src/index.css) containing Inter typography tokens, slate/navy palette, glassmorphism cards, and responsive form styles.
- **Session Storage Manager:** Created [src/state/storage.ts](file:///e:/CA/src/state/storage.ts) implementing `R-STORE-001` with defense against `QuotaExceededError`, storage disabled, and corrupted JSON.
- **Wizard Context & Reducer:** Created [src/state/wizard-context.tsx](file:///e:/CA/src/state/wizard-context.tsx) and [src/state/types.ts](file:///e:/CA/src/state/types.ts) managing step progression, Zod validation guards, and data separation between Student Visa and Tourist Visa models.
- **Build Infrastructure:** Configured [vite.config.ts](file:///e:/CA/vite.config.ts), [index.html](file:///e:/CA/index.html), [src/main.tsx](file:///e:/CA/src/main.tsx), [src/App.tsx](file:///e:/CA/src/App.tsx), and [src/vite-env.d.ts](file:///e:/CA/src/vite-env.d.ts). Added `react`, `react-dom`, `vite`, `@vitejs/plugin-react` to [package.json](file:///e:/CA/package.json).
- **Unit Test Suite 6:** Created [tests/wizard-state.test.ts](file:///e:/CA/tests/wizard-state.test.ts) covering 10 test cases (`TC-STORE-01` to `TC-STORE-05`, quota fallback, reset, and zero network calls).

#### Why Changed
- Establish the operational client-side application shell to house the financial certificate forms while guaranteeing 100% data privacy and tab session persistence.

#### Tests Executed & Results
- `npm test`: **75 passed, 0 failed** across 17 suites (~321ms).
- `npm run typecheck`: **0 errors**.
- `npm run build`: Built production bundle in `dist/` in 218ms.

#### Known Limitations
- Annexures I–V in Tab 4 display a placeholder card; full interactive dynamic row management is scheduled for Milestone 4.

---

## [Milestone 2 & 2.1] — 2026-10-17
### Amount-in-Words Generator & Domain Validation Schemas

#### Added
- **Amount-in-Words Engine:** Created [src/domain/words/amount-to-words.ts](file:///e:/CA/src/domain/words/amount-to-words.ts) (`TASK-203`) translating decimal values to statutory words with cents/pence across USD, GBP, EUR, CAD, AUD, NZD, SGD, and INR.
- **Validation Schemas:** Created [src/domain/validation/schemas.ts](file:///e:/CA/src/domain/validation/schemas.ts) implementing declarative Zod schemas for `CADetails`, `CurrencyDetails`, `StudentVisaClientDetails`, and `TouristVisaClientDetails`. Added `zod` (`^4.6.7`) to `package.json`.
- **Unit Tests:** Created [tests/words.test.ts](file:///e:/CA/tests/words.test.ts) (11 tests) and [tests/validation.test.ts](file:///e:/CA/tests/validation.test.ts) (20 tests).

#### Defect Corrected in Milestone 2.1
- Updated `firmRegistrationNumber` in `CADetailsSchema` from `.optional().or(z.literal(''))` to `.optional().default('')` to ensure complete interface type compatibility with `CADetails` while maintaining mandatory validation if `capacity === 'partner'`.
- Added explicit test coverage for proposed illustrative value `160351.49 USD` alongside authentic `737473.47 USD` benchmark.

#### Tests Executed & Results
- `npm test`: **65 passed, 0 failed** (at milestone close).
- `npm run typecheck`: **0 errors**.

---

## [Milestone 1 & 1.1] — 2026-10-17
### Financial Calculation Engine Baseline

#### Added
- **Currency Converter:** Created [src/domain/calculations/currency-converter.ts](file:///e:/CA/src/domain/calculations/currency-converter.ts) with Decimal division, half-up rounding, and formatting. Added `decimal.js` to `package.json`.
- **Discrepancy Engine:** Created [src/domain/calculations/discrepancy-engine.ts](file:///e:/CA/src/domain/calculations/discrepancy-engine.ts) for dual-tracking $S_{\text{display}}$ vs. $S_{\text{conv}}$.
- **Financial Aggregator:** Created [src/domain/calculations/financial-aggregator.ts](file:///e:/CA/src/domain/calculations/financial-aggregator.ts) with income segregation (`R-INC-001`) and loan quarantine (`R-LOAN-001`).
- **Domain Types:** Created [src/domain/types.ts](file:///e:/CA/src/domain/types.ts).
- **Unit Tests:** Created [tests/calculations.test.ts](file:///e:/CA/tests/calculations.test.ts) (34 tests).

#### Clarification in Milestone 1.1
- Clarified that `roundToTwoDecimals()` is a pure mathematical function accepting negative numbers, whereas financial boundaries (`validateAmountINR`) strictly prevent negative amounts.

#### Tests Executed & Results
- `npm test`: **34 passed, 0 failed**.
- `npm run typecheck`: **0 errors**.
- Baseline officially **frozen**.

---

## [Phase 1: Formal Specifications] — 2026-10-17
### Formal Specifications Architecture

#### Added
- Created 9 specification documents in `e:\CA\specs/` establishing formal requirements, schemas, calculation formulas, templates, UI state machines, design tokens, tasks, open questions, and test plans derived from `Project Bala.pdf`.
