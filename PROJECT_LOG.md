# Project Bala — Engineering Execution Log & Architecture Ledger

**Document ID:** `LOG-BALA-001`  
**Current Timestamp:** 2026-10-17T23:50:00+05:30  
**Repository Path:** `e:\CA`  
**Current Baseline Status:** Milestone 1 Frozen • Milestone 2 Frozen • Milestone 3 Complete  
**Overall Test Health:** **75 tests passing (0 failures, 0 skipped) across 17 suites**  
**TypeScript Typecheck:** **0 errors** (`tsc --noEmit`)  
**Production Bundle Build:** **Passing** (`vite build`, ~200ms)

---

## 1. Executive Status & Summary Matrix

Project Bala is a browser-based financial certificate generation application developed for Chartered Accountants (CAs) in India to produce international visa certificates:
1. **Student Visa — Certificate of Financial Capacity**
2. **Tourist Visa — Net Worth Certificate**

The project strictly adheres to **Spec-Driven Development (SDD)**, where every line of code is directly traceable to explicit requirements in `Project Bala.pdf` and owner-approved specifications.

| Milestone | Scope / Component | Status | Test Suites & Count | Build Status |
| :--- | :--- | :---: | :---: | :---: |
| **Phase 1** | 9 Formal Specifications (`specs/*.md`) | Reviewed & Approved | Traceability Matrix (42 Core TCs) | N/A (Markdown) |
| **Milestone 1 & 1.1** | Pure Decimal Financial Calculation Engine | **Frozen Baseline** | Suite 1, Suite 3, Guards (34 tests) | Zero Errors |
| **Milestone 2 & 2.1** | Amount-in-Words Generator & Zod Schemas | **Frozen Baseline** | Suite 2, Suite 5 (31 tests) | Zero Errors |
| **Milestone 3** | App Foundation, Wizard State Machine & Storage | **Complete (Verified)** | Suite 6 (10 tests) | `vite build` Clean (192ms) |
| **Milestone 4** | Dynamic Annexures I–V & Real-Time Aggregator | *Pending Authorization* | Suite 4 (TC-ANNEX-01 to 04) | Planned |
| **Milestone 5** | Summary Table, Preview & Discrepancy Warnings | *Pending Authorization* | Suite 1, 3 Integration | Planned |
| **Milestone 6** | Client-Side Vector PDF Generation | *Pending Authorization* | Suite 7 (TC-PDF-01 to 07) | Planned |

---

## 2. Chronological Execution Ledger (What, Why & Related Fields)

---

### ENTRY 01: Phase 1 — Formal Specification Baseline
* **Timestamp:** 2026-10-17T12:00:00+05:30 to 18:30:00+05:30
* **Status:** Reviewed and Approved

#### WHAT Was Done
Created and rigorously audited nine comprehensive specification documents in `e:\CA\specs\`:
1. `specs/requirements.md` (`SPEC-REQ-001`): Requirement taxonomy (SR, OAR, REC, UNRES), user roles, and business workflows.
2. `specs/data-schemas.md` (`SPEC-DATA-001`): Formal TypeScript models, discriminated unions, and field rules.
3. `specs/financial-calculation-rules.md` (`SPEC-CALC-001`): Mathematical conversion formulas, precision, half-up rounding, and discrepancy detection.
4. `specs/ui-wizard-state-machine.md` (`SPEC-UI-001`): 5-step wizard lifecycle, navigation matrix, and `sessionStorage` architecture.
5. `specs/certificate-templates.md` (`SPEC-TMPL-001`): Verbatim statutory certificate templates with dynamic variable placeholders.
6. `specs/design.md` (`SPEC-DES-001`): Vanilla CSS tokens, typography, responsive layout, and accessibility rules.
7. `specs/tasks.md` (`SPEC-TASK-001`): 9-phase granular task breakdown with verification criteria.
8. `specs/open-questions.md` (`SPEC-QUES-001`): Register of 7 open accounting/legal ambiguities.
9. `specs/test-plan.md` (`SPEC-TEST-001`): 8 test suites containing 42 uniquely identifiable test cases.

#### WHY It Was Done
- To ensure full fidelity to the handwritten and typed notes in `Project Bala.pdf`.
- To establish clear architectural boundaries between mathematical certainty and CA-dependent subjective accounting decisions before writing application code.
- To prevent AI hallucination of ICAI statutory rules.

#### RELATED FIELDS
- **Governing Source:** `Project Bala.pdf` (Pages 1–9)
- **Governing Requirements:** `SR-AUTH-001` through `SR-UDIN-001`, `R-INC-001`, `R-LOAN-001`, `R-APP-001`, `R-CUR-001`, `UNRES-ROUND-001`
- **Output Files:** [specs/requirements.md](file:///e:/CA/specs/requirements.md), [specs/data-schemas.md](file:///e:/CA/specs/data-schemas.md), [specs/financial-calculation-rules.md](file:///e:/CA/specs/financial-calculation-rules.md), [specs/ui-wizard-state-machine.md](file:///e:/CA/specs/ui-wizard-state-machine.md), [specs/certificate-templates.md](file:///e:/CA/specs/certificate-templates.md), [specs/design.md](file:///e:/CA/specs/design.md), [specs/tasks.md](file:///e:/CA/specs/tasks.md), [specs/open-questions.md](file:///e:/CA/specs/open-questions.md), [specs/test-plan.md](file:///e:/CA/specs/test-plan.md)

---

### ENTRY 02: Milestone 1 & 1.1 — Financial Calculation Engine
* **Timestamp:** 2026-10-17T21:00:00+05:30 to 22:23:00+05:30
* **Status:** **FROZEN BASELINE**

#### WHAT Was Implemented
Built a decoupled, zero-dependency financial calculation engine:
1. `src/domain/calculations/currency-converter.ts`:
   - `validateExchangeRate(exchangeRateINR)`: Guards $E > 0$, finite, non-NaN.
   - `validateAmountINR(amountINR)`: Enforces domain boundary $INR \ge 0$.
   - `convertInrToFcPrecision(amountINR, exchangeRateINR)`: Decimal division without premature intermediate rounding.
   - `roundToTwoDecimals(value)`: Half-up commercial rounding on real numbers (supports negative values at math utility level).
   - `convertAndRoundInrToFc(amountINR, exchangeRateINR)`: Full 2-decimal row conversion.
   - `formatCurrency(amount, currencyCode, currencySymbol)`: International comma formatting.
2. `src/domain/calculations/discrepancy-engine.ts`:
   - `calculateRoundingDiscrepancy(input)`: Computes $S_{\text{display}}$ vs. $S_{\text{conv}}$ and $\Delta = |S_{\text{display}} - S_{\text{conv}}|$. Dynamically flags warnings when $\Delta > 0$ while enforcing `accountingApprovalStatus: 'unresolved'` and `certificateFinalEligibility: 'provisional_only'`.
3. `src/domain/calculations/financial-aggregator.ts`:
   - `calculateAnnexureSubtotal(rows, exchangeRateINR)`: High-precision row summation.
   - `aggregateFinancialSummary(annexures, currency)`: Aggregates Confirmed Assets (I, II, V), segregates Annual Income (III per `R-INC-001`), quarantines Education Loan (IV per `R-LOAN-001`), and executes portfolio discrepancy tracking.
4. `tests/calculations.test.ts`: 34 unit tests verifying floating-point drift elimination, half-up rounding transitions, edge-case guards, and high-net-worth scalability.

#### WHY It Was Designed This Way
- **Eliminate Binary Floating-Point Errors:** Standard JavaScript numbers (`0.1 + 0.2 !== 0.3`) cause drift on large valuations. Using `Decimal.js` guarantees financial fidelity.
- **Enforce Statutory Accounting Boundaries:** 
  - Annual income is recurring P&L and must **never** be added to cumulative Net Worth assets (`R-INC-001`).
  - Sanctioned education loans are liabilities on personal balance sheets but study funding for visa officers; they must remain quarantined under `pending_ca_review` (`R-LOAN-001`).
  - Subtotal rounding discrepancies must be visibly tracked without arbitrarily forcing CA approval (`UNRES-ROUND-001`).

#### RELATED FIELDS
- **Governing Requirements:** `SR-CALC-001`, `R-CUR-001`, `R-INC-001`, `R-LOAN-001`, `REC-PREC-001`, `UNRES-ROUND-001`
- **Governing Spec:** `specs/financial-calculation-rules.md` (`SPEC-CALC-001`)
- **Linked Tasks:** `TASK-201`, `TASK-202`
- **Source Code Files:**
  - [src/domain/types.ts](file:///e:/CA/src/domain/types.ts)
  - [src/domain/calculations/currency-converter.ts](file:///e:/CA/src/domain/calculations/currency-converter.ts)
  - [src/domain/calculations/discrepancy-engine.ts](file:///e:/CA/src/domain/calculations/discrepancy-engine.ts)
  - [src/domain/calculations/financial-aggregator.ts](file:///e:/CA/src/domain/calculations/financial-aggregator.ts)
  - [src/domain/calculations/index.ts](file:///e:/CA/src/domain/calculations/index.ts)
- **Test File:** [tests/calculations.test.ts](file:///e:/CA/tests/calculations.test.ts)
- **Verification Command:** `node --test tests/calculations.test.ts` (34 passed, 0 failed)

---

### ENTRY 03: Milestone 2 & 2.1 — Amount-in-Words Generator & Validation Schemas
* **Timestamp:** 2026-10-17T22:24:00+05:30 to 23:37:00+05:30
* **Status:** **FROZEN BASELINE**

#### WHAT Was Implemented
1. `src/domain/words/amount-to-words.ts` (TASK-203):
   - Decimal-safe translation of numbers into formal statutory words with cents/pence.
   - Benchmark fidelity (`TC-WORD-01`): `737473.47 USD` $\rightarrow$  
     `"United States Dollars Seven Hundred Thirty-Seven Thousand Four Hundred Seventy-Three and Forty-Seven Cents only"`.
   - Multi-currency unit mapping: USD, GBP (Pence/Penny), EUR, CAD, AUD, NZD, SGD, and INR (Indian Lakhs/Crores).
   - Zero amounts, zero cents, single-digit cents, singular/plural minor units.
2. `src/domain/validation/schemas.ts` (TASK-204 partial):
   - `CADetailsSchema`: Enforces 4–8 digit numeric membership numbers; conditional mandatory FRN if partner; excludes unrequested phone/email fields.
   - `CurrencyDetailsSchema`: Validates country, 3-letter currency code, strictly positive exchange rate.
   - `StudentVisaClientDetailsSchema`: Validates applicant, relationship prefix (`S/o`, `D/o`, `W/o`), relative name, Indian address, passport, loan toggle.
   - `TouristVisaClientDetailsSchema`: Dynamic multi-applicant array (`min(1)` per `R-APP-001`), inviter details, conditional employment/student details.
   - `ClientDetailsSchema`: Discriminated union on `certificateType`.
3. `tests/words.test.ts` & `tests/validation.test.ts`: 31 unit tests verifying all boundary conditions.

#### WHY It Was Designed This Way
- **Benchmark Fidelity:** Project Bala.pdf (Page 7) provides a specific sample certificate format; the amount-in-words converter matches its exact casing and hyphenation.
- **Avoiding Unsupported Constraints:** Senior CAs have 5-digit membership numbers; firm registration formats vary; phone and email are not on Tab 1 of the PDF. The schemas enforce only documented rules without inventing arbitrary restrictions.

#### RELATED FIELDS
- **Governing Requirements:** `SR-REP-001`, `R-CUR-001`, `R-APP-001`, `UNRES-WORD-001`, `R-UDIN-001`
- **Governing Spec:** `specs/data-schemas.md` (`SPEC-DATA-001`), `specs/financial-calculation-rules.md` (Section 5)
- **Linked Tasks:** `TASK-203`, `TASK-204`
- **Source Code Files:**
  - [src/domain/words/amount-to-words.ts](file:///e:/CA/src/domain/words/amount-to-words.ts)
  - [src/domain/words/index.ts](file:///e:/CA/src/domain/words/index.ts)
  - [src/domain/validation/schemas.ts](file:///e:/CA/src/domain/validation/schemas.ts)
  - [src/domain/validation/index.ts](file:///e:/CA/src/domain/validation/index.ts)
- **Test Files:** [tests/words.test.ts](file:///e:/CA/tests/words.test.ts), [tests/validation.test.ts](file:///e:/CA/tests/validation.test.ts)
- **Verification Command:** `node --test tests/words.test.ts tests/validation.test.ts` (31 passed, 0 failed)

---

### ENTRY 04: Milestone 3 — Application Foundation, Wizard State & Session Storage
* **Timestamp:** 2026-10-17T23:39:00+05:30 to 23:48:00+05:30
* **Status:** **COMPLETE & VERIFIED**

#### WHAT Was Implemented
1. `src/state/types.ts`:
   - Wizard step enumeration: `'entry' | 'cert_select' | 'ca_details' | 'currency' | 'client' | 'annexures' | 'preview'`.
   - `WizardDraftPayload` serialized session contract.
2. `src/state/storage.ts`:
   - Robust `sessionStorage` manager for `'project_bala_draft'`.
   - Error handlers for `QuotaExceededError`, storage disabled/inaccessible, and malformed JSON recovery.
   - Zero writes to `localStorage` guarantee (`R-STORE-001`).
3. `src/state/wizard-context.tsx`:
   - React Context and `useWizard()` hook.
   - Sequential step transitions with Zod validation guards on `goToNextStep()`.
   - Backward navigation with zero data loss.
   - Data segregation between `studentClientDetails` and `touristClientDetails`.
   - Safe `resetDraft()` purging session storage and resetting state to defaults.
4. UI Shell & Presentation:
   - [src/components/WizardShell.tsx](file:///e:/CA/src/components/WizardShell.tsx): Header, privacy badge, warning banners, stepper, active step views, navigation actions.
   - [src/index.css](file:///e:/CA/src/index.css): Vanilla CSS design system with curated slate/navy/blue tokens, accessible forms, and glassmorphic cards.
   - [src/App.tsx](file:///e:/CA/src/App.tsx), [src/main.tsx](file:///e:/CA/src/main.tsx), [index.html](file:///e:/CA/index.html), [vite.config.ts](file:///e:/CA/vite.config.ts).
5. `tests/wizard-state.test.ts`:
   - 10 unit tests covering storage roundtrip, reset, malformed JSON recovery, quota fallback, data separation, and zero external network request verification (`TC-STORE-01` to `TC-STORE-05`).

#### WHY It Was Designed This Way
- **Client-Side Data Privacy (`R-STORE-001`, `NFR-PRIV-001`):** Client financial records must never touch a remote backend or third-party tracking script.
- **Session Scoping:** Session storage guarantees data survives in-tab page reloads (`F5`) but is terminated upon tab closure.
- **Fail-Safe Graceful Degradation:** If private browsing or corporate security blocks storage access, the app warns the user and operates seamlessly in volatile memory.

#### RELATED FIELDS
- **Governing Requirements:** `SR-AUTH-001`, `SR-CERT-001`, `SR-TAB-001`–`SR-TAB-003`, `R-STORE-001`, `NFR-PRIV-001`
- **Governing Spec:** `specs/ui-wizard-state-machine.md` (`SPEC-UI-001`), `specs/design.md` (`SPEC-DES-001`)
- **Linked Tasks:** `TASK-301`, `TASK-302`, `TASK-401`, `TASK-402`, `TASK-501`–`TASK-504`
- **Source Code Files:**
  - [src/state/types.ts](file:///e:/CA/src/state/types.ts)
  - [src/state/storage.ts](file:///e:/CA/src/state/storage.ts)
  - [src/state/wizard-context.tsx](file:///e:/CA/src/state/wizard-context.tsx)
  - [src/state/index.ts](file:///e:/CA/src/state/index.ts)
  - [src/components/WizardShell.tsx](file:///e:/CA/src/components/WizardShell.tsx)
  - [src/index.css](file:///e:/CA/src/index.css)
  - [src/App.tsx](file:///e:/CA/src/App.tsx)
  - [src/main.tsx](file:///e:/CA/src/main.tsx)
  - [index.html](file:///e:/CA/index.html)
  - [vite.config.ts](file:///e:/CA/vite.config.ts)
  - [src/vite-env.d.ts](file:///e:/CA/src/vite-env.d.ts)
- **Test File:** [tests/wizard-state.test.ts](file:///e:/CA/tests/wizard-state.test.ts)
- **Verification Command:** `node --test tests/**/*.test.ts` (75 passed, 0 failed)
- **Build Verification:** `vite build` (Built in 192ms, 0 errors)

---

## 3. Active Unresolved Decisions Register

These items are deliberately kept unresolved behind software safeguards to prevent unapproved assumptions:

| ID | Title | Summary of Current Working Behavior | Blocking Status |
| :--- | :--- | :--- | :--- |
| **`UNRES-LOAN-001`** | Education Loan Treatment | Quarantined under `[Pending CA Review]`. Displayed separately; **never** added to or deducted from assets. | Blocks final certification; does not block demo/prototype. |
| **`UNRES-ROUND-001`** | Subtotal Rounding Dilemma | Uses Approach B provisionally. When $\Delta > 0$, displays calculated delta in destination currency and forces `accountingApprovalStatus: 'unresolved'`. | Blocks final certification; does not block demo/prototype. |
| **`UNRES-WORD-001`** | Amount-in-Words Legal Format | Follows Page 7 format verbatim (`United States Dollars ... only`). Wording conventions flagged for CA sign-off. | Non-blocking prototype standard. |
| **`R-UDIN-001`** | UDIN Status | Manual entry string; optional in draft mode. Labeled unverified in preview. | Requires CA entry prior to final signing. |

---

## 4. Current Test Suite Directory & Mapping

```
tests/
├── calculations.test.ts  (34 tests)
│   ├── Suite 1: Currency Conversion & Decimal Precision (TC-CALC-01 to TC-CALC-05)
│   ├── Input Validation & Error Guards
│   ├── Suite 1: Rounding Discrepancy Engine (TC-CALC-06 to TC-CALC-10)
│   ├── Suite 3: Accounting Boundaries & Summary Aggregator (TC-ACCT-01, TC-ACCT-02)
│   └── Dynamic Currency Formatting & Scalability
├── words.test.ts         (11 tests)
│   └── Suite 2: Amount-in-Words Generation (TC-WORD-01 to TC-WORD-05, singulars, Indian scales)
├── validation.test.ts    (20 tests)
│   ├── Suite 5: CADetailsSchema Validation
│   ├── Suite 5: CurrencyDetailsSchema Validation
│   ├── Suite 5: StudentVisaClientDetailsSchema Validation
│   ├── Suite 5: TouristVisaClientDetailsSchema Validation (R-APP-001)
│   └── Suite 5: ClientDetailsSchema Discriminated Union
└── wizard-state.test.ts  (10 tests)
    ├── Suite 6: Draft Storage & Restoration (TC-STORE-01, TC-STORE-02, TC-STORE-03)
    ├── Suite 6: Defensive Storage & Fault Tolerance (TC-STORE-04)
    ├── Suite 6: State Navigation & Data Separation
    └── Suite 6: Privacy & Network Isolation (TC-STORE-05, NFR-PRIV-001)
```
**Total Active Test Count: 75 Passed • 0 Failed • 0 Skipped**

---

### ENTRY 05: VisaCert Studio — Professional UI Redesign & Branding Milestone
* **Timestamp:** 2026-10-18T00:00:00+05:30 to 00:25:00+05:30
* **Status:** Complete & Verified
* **What Was Done:**
  1. *Brand Identity:* Introduced provisional product name **VisaCert Studio** with tagline *"Financial Certificates, Clearly Prepared"* in the user interface, while preserving `project-bala` repository and package names.
  2. *Design System:* Implemented pure Vanilla CSS design system in `src/index.css` with Ivory canvas (`#faf9f5`), Deep Emerald actions (`#064e3b`), dark charcoal text (`#1c1917`), subtle neutral borders (`#e7e5e4`), and restrained shadows.
  3. *Dynamic Financial Annexures UI:* Built interactive dynamic row tables for Annexures I–V with Add/Remove controls and real-time reactive conversion from INR to foreign currency.
  4. *Summary & Certificate Preview:* Connected the frozen `aggregateFinancialSummary()` engine to derive live totals, segregated Annual Income per `R-INC-001`, quarantined Education Loans per `R-LOAN-001`, displayed rounding discrepancy warnings per `UNRES-ROUND-001`, translated totals into legal words via `amountToWords()`, and rendered an authentic formal certificate preview sheet with CA signature block.
  5. *State Model Extension:* Extended `src/state/types.ts` and `src/state/wizard-context.tsx` with dynamic annexure actions while preserving backward-compatible session draft storage.
* **Why It Was Done:**
  - Fulfill owner request to upgrade Project Bala into a polished, professional financial-certificate SaaS application meeting CA expectations and WCAG AAA/AA accessibility standards.
* **Files Modified:**
  - `src/state/types.ts`
  - `src/state/wizard-context.tsx`
  - `src/index.css`
  - `src/components/WizardShell.tsx`
  - `index.html`
  - `specs/design.md`
  - `docs/PROJECT_OVERVIEW.md`
  - `docs/ARCHITECTURE.md`
  - `docs/FILE_GUIDE.md`
  - `docs/DECISIONS.md`
  - `docs/CHANGELOG.md`
  - `PROJECT_LOG.md`
* **Verification & Results:**
  - `npm test`: **75 passed, 0 failed** across 17 suites.
  - `npm run typecheck`: **0 errors**.
  - `npm run build`: Production bundle generated cleanly (CSS 13.72 kB, JS 406.62 kB).
  - Browser subagent completed end-to-end interactive verification of both certificate paths, CA forms, currency settings, dynamic annexures, live calculations, and certificate preview sheet.
