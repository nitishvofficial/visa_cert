# Implementation Audit — VisaCert Studio (Project Bala)

**Document ID:** `DOC-AUDIT-001`  
**Audit Date:** 2026-11-28  
**Baseline Version:** `1.0.0`  
**Audit Scope:** Full repository inspection (`specs/`, `docs/`, `src/`, `tests/`, `package.json`, `index.html`, `vite.config.ts`, `tsconfig.json`) and baseline test/build verification.

---

## 1. Baseline Verification Results

| Check | Command | Result |
| :--- | :--- | :--- |
| TypeScript Type Check | `npm run typecheck` (`tsc --noEmit`) | **PASS** — 0 errors |
| Unit Test Suite | `npm test` (`node --test tests/**/*.test.ts`) | **PASS** — 75 passed, 0 failed across 17 suites (~397ms) |
| Production Build | `npm run build` (`vite build`) | **PASS** — CSS 72.05 kB, JS 471.17 kB |

---

## 2. Current Architecture

The application is a client-side React 19 + TypeScript + Vite 8 + Tailwind CSS v4 workspace organized into three tiers:

1. **Pure Domain Core (`src/domain/`):**
   - `calculations/currency-converter.ts`: `decimal.js` (`precision: 30`, `ROUND_HALF_UP`) INR-to-FC conversion, validation guards (`InvalidExchangeRateError`, `InvalidAmountError`), and formatting.
   - `calculations/discrepancy-engine.ts`: Dual tracking of $S_{\text{display}}$ (sum of individually rounded row FCs) vs. $S_{\text{conv}}$ (rounded aggregate INR sum / rate), enforcing the three-state approval model (`hasDiscrepancy`, `accountingApprovalStatus: 'unresolved'`, `certificateFinalEligibility: 'provisional_only'`).
   - `calculations/financial-aggregator.ts`: Aggregates Annexures I + II + V into Net Worth, isolates Annexure III (Annual Income, `R-INC-001`), and quarantines Annexure IV (Education Loan, `R-LOAN-001`).
   - `words/amount-to-words.ts`: Multi-currency amount-in-words converter supporting `USD`, `GBP`, `EUR`, `CAD`, `AUD`, `NZD`, `SGD` (international scale) and `INR` (Indian scale: Lakhs/Crores).
   - `validation/schemas.ts`: Zod v4 schemas for `CADetails`, `CurrencyDetails`, `StudentVisaClientDetails`, `TouristVisaClientDetails`, and `ClientDetailsSchema` discriminated union.
2. **State & Storage Layer (`src/state/`):**
   - `storage.ts`: `sessionStorage` adapter locked to key `project_bala_draft` with zero `localStorage` writes and graceful fallback on `QuotaExceededError`, disabled storage, and malformed JSON.
   - `wizard-context.tsx`: React Context managing 7-step sequential navigation, Zod step validation guards, `summary` derivation via `useMemo`, and `sessionStorage` persistence.
3. **Presentation Layer (`src/components/`, `src/index.css`):**
   - `src/components/ui/`: `Button`, `Card`, `Badge`, `Input`, `Stepper`, `Table`.
   - `src/components/WizardShell.tsx`: Monolithic 1,821-line component containing all 7 wizard steps, forms, annexure tables, summary view, and certificate preview.

---

## 3. Existing Working Features

- Deterministic `decimal.js` currency conversion, half-up 2-decimal rounding, and dynamic rounding discrepancy detection (`UNRES-ROUND-001`).
- Strict segregation of Annual Family Income (`R-INC-001`) and quarantine of Education Loans (`R-LOAN-001`).
- International & Indian amount-in-words generation verified against benchmark `737473.47 USD`.
- Zod validation schemas for CA details (including conditional FRN for partners), currency config, student client details, and tourist client details.
- `sessionStorage`-scoped draft persistence (`project_bala_draft`) with fault-tolerant recovery and zero `localStorage` writes.
- 7-step sequential wizard with dynamic row add/remove across Annexures I–V and browser `window.print()` / clipboard copy triggers.

---

## 4. Existing Defects

### Critical UI & Functional Defects
1. **Severe Dark/Light Theme Conflict (`WizardShell.tsx` vs `src/index.css` & `src/components/ui/`):**
   - `src/index.css` and UI primitives (`Button`, `Input`, `Table`, `Stepper`, `Badge`) are styled for a light surface palette (`#f5f5f7` / `#ffffff`, `#1d1d1f` dark text), whereas `WizardShell.tsx` uses dark-theme text and dark-glass classes (`text-white`, `text-slate-300`, `text-slate-100`, `bg-slate-950/50`).
   - Because `.pro-card` and `Table` have `#ffffff` backgrounds, headings, labels, and converted FC values render as white/light-slate text on white backgrounds (severely low contrast / invisible).
2. **Incomplete Tourist Visa Form & Silent Validation Deadlock (`WizardShell.tsx` lines 921–1076):**
   - `TouristVisaClientDetailsSchema` requires `permanentAddress`, `purposeOfVisit`, `purposeOfVisitOther` (when `'others'`), `inviterStatus` (`'employed'` | `'student'`), and nested `employmentDetails` (`designation`, `companyName`, `companyAddress`) or `studentDetails` (`collegeName`, `collegeAddress`, `course`).
   - `WizardShell.tsx` only renders `applicants`, `inviterName`, `inviterGender`, and `inviterForeignAddress`. Missing inputs and missing inline `stepErrors` rendering prevent any Tourist Visa user from advancing past the `client` step.
3. **Missing Tourist Visa Certificate Template (`WizardShell.tsx` lines 1688–1747 & 105–128):**
   - Selecting `tourist_visa` renders the Student Visa legal paragraph (citing only `applicants[0]`) instead of the `SPEC-TMPL-001` §3 Tourist Visa template (inviter employed/student background, `his/her` pronouns, multi-applicant passport table, permanent residence & return intent, and Financial Data Questionnaire section).
4. **Literal `$` Typo in Student Certificate Text (`WizardShell.tsx` line 1714):**
   - `...</strong>${certificateType === 'student_visa' ? ...}` places a literal `$` character inside JSX text directly after the applicant name.
5. **Hardcoded Zero Rounding Drift Badge (`WizardShell.tsx` lines 1553–1556):**
   - Step 5 (`annexures`) unconditionally renders `Zero Rounding Drift ($0.00 Discrepancy)` without inspecting `summary.roundingDiscrepancy.hasDiscrepancy`.
6. **Stale Row `amountFC` When Exchange Rate Changes (`wizard-context.tsx` lines 306–312, 411–436):**
   - `updateCurrencyDetails` does not update or re-derive individual annexure rows' `amountFC`. Changing `exchangeRateINR` updates `summary`, leaving per-row FC columns stale.
   - Currency presets (`WizardShell.tsx` lines 683–689) also fail to update `currencyName`.
7. **Incomplete Printable Certificate & Print CSS Bugs (`WizardShell.tsx` lines 1688–1747, `src/index.css` lines 55–83):**
   - Printable certificate paper omits the Summary of Sources of Funds table, Annexure I–V detail tables, Annual Income section, Education Loan disclosure, Notes 1–4, exchange rate disclosure, and provisional prototype disclaimers.
   - `Stepper` renders a `<div>` without `.no-print`, while `@media print` only hides `nav`, causing the sticky stepper to appear in print output.
   - Sign-off block hardcodes `Proprietor / Partner` rather than reflecting `caDetails.capacity`.
8. **Misleading `INITIAL_ANNEXURES` & Unwired `[ENTER ↵]` Label:**
   - `INITIAL_ANNEXURES` (`src/state/types.ts` lines 193–245) pre-populates synthetic Hyderabad/SBI/HDFC rows (`0` INR) in fresh drafts instead of clean defaults or explicit demo profiles.
   - Continue button displays `[ENTER ↵]` (`WizardShell.tsx` line 1791) with no keyboard submit handler.

---

## 5. Financial Correctness Risks

1. **Duplicate Stored vs. Derived `amountFC`:** Storing `amountFC` inside `AnnexureData` rows risks drift whenever `exchangeRateINR` changes or drafts are edited/imported. Foreign-currency row values should be deterministically derived from `(amountINR, exchangeRateINR)` via the domain engine.
2. **Missing Ownership Percentage / Validation Warnings:** While joint ownership names are captured in Annexure I (`heldInNameOf`) and Annexure IV (`loanHeldInNameOf`), there is no ownership share calculation or structured warning engine for missing descriptions, zero-total assets, missing supporting evidence, duplicate rows, or exchange-rate anomalies.
3. **Lack of Explicit CA Review & Approval Gate:** Completing the wizard immediately labels the certificate *"Ready for Attestation"* without separating `Draft`, `Data Complete`, `Pending CA Review`, `Approved`, and `Generated` lifecycle states (`UNRES-ROUND-001` / `R-PDF-001`).

---

## 6. Privacy and Security Risks

1. **External Google Fonts Requests (`index.html` lines 11–15):** Loads 5 Google Font families (`DotGothic16`, `Inter`, `JetBrains Mono`, `Merriweather`, `Space Mono`) from `fonts.googleapis.com` / `fonts.gstatic.com` (two of which are unused), violating strict zero-external-network isolation (`NFR-PRIV-001` / `TC-STORE-05`).
2. **No Strict CSP / Offline Font Fallback:** Missing `Content-Security-Policy` hardening and self-contained typography stack.
3. **Unvalidated Draft Deserialization (`src/state/storage.ts` line 145):** Casts parsed JSON directly to `WizardDraftPayload` without Zod schema validation or version migration checks.
4. **No Encrypted Export / Explicit Session Timeout / File Upload Validation:** Required for Phase 4 local evidence and portable draft handling.
5. **9x Repeated `sessionStorage` Reads on Mount (`wizard-context.tsx` lines 96–145):** Each `useState` initializer invokes `loadDraftFromSessionStorage` independently.

---

## 7. UI/UX Problems

- **No Workspace Navigation Shell:** Lacks collapsible sidebar, top bar, Dashboard, Clients directory, Financial Records view, Review & Approval workspace, Templates browser, and Settings.
- **Monolithic `WizardShell.tsx` (1,821 lines):** Mixes layout, navigation, all 7 steps, all 5 annexure tables, certificate text templating, and print styling in one file.
- **No Step-Level Error Summary or Scroll-to-Error:** Validation failures in long forms can go unnoticed; Tourist Visa shows no inline errors at all.
- **No Annexure Subtotals or Indian Numbering Helper:** Entering large INR sums (e.g., `12500000`) provides no formatted INR grouping (`₹ 1,25,00,000`) or per-annexure subtotal row.

---

## 8. Missing Functionality

1. **Client & Certificate Management Workspace:** Persistent session-scoped/IndexedDB-consented local client directory, multi-certificate tracking per client, search, and filtering.
2. **Functional Dashboard:** Real-data metrics (total, draft, pending CA review, approved), recent clients/activity, quick create.
3. **CA Review & Approval Workspace:** Dedicated inspection screen for reconciliation checks, missing evidence, validation status, review notes, Approve / Request Correction actions, and explicit approval gate.
4. **Evidence Management Module:** Local attachment of supporting documents per annexure entry (IndexedDB with explicit consent, file type/size validation, verification status `Missing` / `Pending Verification` / `Verified` / `Rejected`, remarks, deletion controls).
5. **Vector PDF Generation Engine (`pdfmake`):** `StudentVisaCertificateRenderer` and `TouristVisaCertificateRenderer` with A4 layout, repeated table headers, auto page breaks, page numbers, Notes 1–4, disclaimers, and unit tests.
6. **1-Click Synthetic Demo Profiles (`R-DEMO-001`):** Student Visa (US) and Tourist Visa (UK) demo loaders with `DEMO — FICTIONAL DATA` badge scoping.
7. **Security, Export & Advanced Tools:** Web Crypto API optional encrypted JSON export/import, audit trail log, exchange rate metadata (direction, effective date, source, override reason), financial reconciliation assistant, optional local OCR preparation interface, and expanded unit/integration/E2E tests.

---

## 9. Recommended Implementation Order

1. **Phase 1 — Foundation & Critical Defect Fixes:**
   - Remove external font leaks in `index.html`; establish clean Light Accounting SaaS design system (`#f8fafc` neutral canvas, `#ffffff` surfaces, deep navy `#0f2942` primary, muted blue accents, readable Inter + tabular monospace).
   - Fix all critical defects: Tourist Visa complete form + validation errors, complete Student & Tourist printable A4 certificates (`SPEC-TMPL-001`), literal `$` typo, hardcoded rounding badge, exchange rate recalculation/derivation, and explicit certificate status lifecycle.
2. **Phase 2 — Architecture Refactoring & Central Financial Engine:**
   - Refactor monolithic `WizardShell.tsx` into modular `src/domain/`, `src/infrastructure/`, `src/state/`, `src/features/`, and `src/components/ui/` modules.
   - Centralize immutable financial calculation & structured warning/reconciliation engine (including ownership percentage support) and expand domain + integration tests.
3. **Phase 3 — Workspace, Clients, Dashboard & CA Review:**
   - Build collapsible sidebar + top bar shell with Dashboard, Clients, Certificates (7-step wizard + Demo loaders), Financial Records, Review & Approval, Templates, and Settings.
   - Implement explicit CA Review & Approval workflow with audit trail and exchange rate metadata.
4. **Phase 4 — Evidence Management, PDF Export & Security:**
   - Implement IndexedDB-backed (opt-in consent + clear purge) Evidence Management module with file type/size validation.
   - Implement `pdfmake` vector PDF generation (`StudentVisaCertificateRenderer`, `TouristVisaCertificateRenderer`) and Web Crypto encrypted export/import + session timeout.
5. **Phase 5 — Reconciliation Assistant, Local OCR Interface & Full Verification:**
   - Wire Financial Reconciliation Assistant and optional local OCR extraction adapter (strictly CA-confirmed, zero external upload).
   - Expand unit, integration, and Playwright E2E test suites; verify `tsc --noEmit`, all tests, and `vite build`.
