# Implementation Task Breakdown — Project Bala

**Document ID:** `SPEC-TASK-001`  
**Version:** `1.0.0`  
**Status:** Approved for Review (Execution Pending Formal Approval)  
**Target Timeline:** 1–2 Weeks Prototype  
**Governing Directive:** **DO NOT BEGIN EXECUTING THESE TASKS UNTIL EXPLICITLY APPROVED BY PROJECT OWNER.**

---

## 1. Overview & Task Dependency Graph

Every task is designed to be small, atomic, independently testable, and strictly linked to confirmed Requirement IDs.

```
[Phase 1: Scaffolding] ──► [Phase 2: Core Domain Engine]
                                   │
                                   ▼
[Phase 4: Design Tokens] ─► [Phase 3: State & Session Store]
       │                           │
       ▼                           ▼
[Phase 5: Tabs 1–3 UI] ───► [Phase 6: Dynamic Annexures (Tab 4)]
                                   │
                                   ▼
                            [Phase 7: Summary & Loan Quarantine (Tab 5)]
                                   │
                                   ▼
                            [Phase 8: Templates & PDF Export]
                                   │
                                   ▼
                            [Phase 9: Synthetic Demo & Verification]
```

---

## 2. Phase 1: Project Scaffolding & Tooling Foundation
*Goal: Initialize a clean, type-safe development environment with zero boilerplate bloat.*

* **TASK-101: Initialize Vite React TypeScript Workspace**
  * **Linked Requirements:** `NFR-COMP-001`, `SPEC-DES-001`
  * **Action:** Setup clean Vite + React 18 + TypeScript configuration with strict mode enabled.
  * **Verification (Planned — not yet executed):** `npm run dev` serves empty clean page with zero console errors.

* **TASK-102: Install Production Dependencies**
  * **Linked Requirements:** `REC-PREC-001`, `R-PDF-001`
  * **Action:** Install `decimal.js` for precision math and `pdfmake` for client-side structured vector PDF export.
  * **Verification (Planned — not yet executed):** Type declarations compile cleanly in `tsconfig.json`.

---

## 3. Phase 2: Core Domain Engine (Pure TypeScript)
*Goal: Build the financial calculation and translation engine completely decoupled from React.*

* **TASK-201: Implement Decimal Currency Conversion Engine**
  * **Linked Requirements:** `SR-CALC-001`, `R-CUR-001`, `SPEC-CALC-001`
  * **Action:** Write pure functions: `convertInrToFc(amountInr, rate)` with half-up 2-decimal rounding.
  * **Verification (Planned — not yet executed):** Unit tests confirm $₹84,50,000 / 84.50 = 100000.00$ exactly.

* **TASK-202: Implement Aggregation, Income Separation & Rounding Discrepancy Engine**
  * **Linked Requirements:** `SR-SUM-001`, `R-INC-001`, `R-LOAN-001`, `UNRES-ROUND-001`
  * **Action:** Write pure aggregator functions:
    1. Segregate Asset sum, Annual Income sum, and Quarantined Loan sum.
    2. Compute both Displayed Row Sum $S_{display}$ and Converted Aggregate $S_{conv}$.
    3. Flag `hasDiscrepancy = true` and populate delta if $S_{display} \ne S_{conv}$.
  * **Verification (Planned — not yet executed):** Unit tests prove Annual Income is never added to Assets; discrepancy detection correctly identifies 1-cent variance on test inputs.

* **TASK-203: Implement International Currency Amount-in-Words Generator**
  * **Linked Requirements:** `SR-REP-001`, `R-CUR-001`, `SPEC-CALC-001`, `UNRES-WORD-001`
  * **Action:** Write converter translating arbitrary decimals into formal legal words with cents/pence.
  * **Verification (Planned — not yet executed):** Test verifies benchmark: `737473.47 USD` produces *"United States Dollars Seven Hundred Thirty-Seven Thousand Four Hundred Seventy-Three and Forty-Seven Cents only"*.

---

## 4. Phase 3: Application State & Session Lifecycle
*Goal: Manage the wizard lifecycle using browser-managed session storage.*

* **TASK-301: Implement Browser Tab Session Store (`sessionStorage`)**
  * **Linked Requirements:** `R-STORE-001`, `SPEC-UI-001`
  * **Action:** Implement React Context / Hook serialized to `sessionStorage`. Restore draft on in-tab refresh (`F5`); fall back gracefully to volatile React state if storage throws quota/security error with clear UI warning. Guarantee zero writes to `localStorage` and zero URL query leaks.
  * **Verification (Planned — not yet executed):** Draft survives page refresh within the same tab; closing tab terminates draft; `localStorage` remains empty; fallback notification displays if storage is blocked.

* **TASK-302: Implement Wizard State Machine & Navigation Guards**
  * **Linked Requirements:** `SR-CERT-001`, `SPEC-UI-001`
  * **Action:** Step navigation logic enforcing validation gates before advancing to the next tab.
  * **Verification (Planned — not yet executed):** User cannot advance to Tab 2 without valid CA details.

---

## 5. Phase 4: UI Design System & Component Library
*Goal: Implement a modern, premium Vanilla CSS design system.*

* **TASK-401: Design System & Tokens (`tokens.css`, `app.css`)**
  * **Linked Requirements:** `NFR-AESTH-001`, `SPEC-DES-001`
  * **Action:** Modern typography, high-contrast accessible tables, subtle glassmorphism cards, and button styles.
  * **Verification (Planned — not yet executed):** Consistent visual hierarchy across screen sizes $\ge 1024\text{px}$.

* **TASK-402: Stepper & Navigation Shell Component**
  * **Linked Requirements:** `SPEC-UI-001`
  * **Action:** 5-step interactive wizard header showing current step, completion icons, and privacy banner.
  * **Verification (Planned — not yet executed):** Step indicators update dynamically on tab transitions.

---

## 6. Phase 5: Form Tabs 1–3 Implementation
*Goal: Complete CA, Currency, and Client Details forms.*

* **TASK-501: Implement Tab 1 (CA Details Form)**
  * **Linked Requirements:** `SR-TAB-001`, `R-UDIN-001`
  * **Action:** CA Name, Capacity dropdown, Membership No, Firm Name, FRN, Address, Place, Date, UDIN.
  * **Verification (Planned — not yet executed):** FRN is conditionally required when Capacity is "Partner".

* **TASK-502: Implement Tab 2 (Currency & Live Exchange Rate)**
  * **Linked Requirements:** `SR-TAB-002`, `R-CUR-001`
  * **Action:** Country lookup selector, currency auto-suggestion, manual exchange rate input, formula display.
  * **Verification (Planned — not yet executed):** Changing rate instantly updates formula preview indicator.

* **TASK-503: Implement Tab 3A (Student Visa Client Form)**
  * **Linked Requirements:** `SR-TAB-003`, `SR-COND-001`
  * **Action:** Applicant Name, S/o-D/o-W/o dropdown, Relative Name, Address, Passport, Education Loan toggle.
  * **Verification (Planned — not yet executed):** Toggling Education Loan updates form state.

* **TASK-504: Implement Tab 3B (Tourist Visa Multi-Applicant Dynamic Form)**
  * **Linked Requirements:** `SR-TAB-003`, `R-APP-001`
  * **Action:** Dynamic applicant table (Add/Remove rows), Inviter details, Gender dropdown, Employment vs. Student toggle.
  * **Verification (Planned — not yet executed):** Adding 3 applicants updates state; removing applicant preserves others without index corruption.

---

## 7. Phase 6: Tab 4 Dynamic Annexures
*Goal: Dynamic financial tables with unbounded rows and live currency calculations.*

* **TASK-601: Build Dynamic Annexure Table Component**
  * **Linked Requirements:** `SR-ANNEX-001`, `SR-CALC-001`
  * **Action:** Generic reusable table component with Add Row, Delete Row, INR input, and live FC calculation.
  * **Verification (Planned — not yet executed):** Supports adding 20+ rows smoothly with $< 16\text{ms}$ calculation reactivity.

* **TASK-602: Wire Annexures I, II, III, and V**
  * **Linked Requirements:** `SR-TAB-004`, `R-INC-001`
  * **Action:** Wire category dropdowns, metadata fields (measurements, account numbers), and subtotal footers.
  * **Verification (Planned — not yet executed):** Subtotals match the sum of row figures.

* **TASK-603: Wire Conditional Annexure IV (Education Loan)**
  * **Linked Requirements:** `SR-COND-001`, `R-LOAN-001`
  * **Action:** Conditionally render Annexure IV only when Student Visa + Loan Availed is true.
  * **Verification (Planned — not yet executed):** Hidden and excluded for Tourist Visa or when Loan Availed is false.

---

## 8. Phase 7: Tab 5 Summary & Loan Quarantine
*Goal: Executive financial summary with accounting safeguards.*

* **TASK-701: Implement Summary Table Component**
  * **Linked Requirements:** `SR-SUM-001`, `R-INC-001`
  * **Action:** Consolidates Annexure row totals with reference tags; displays Annual Income in a distinct separate block.
  * **Verification (Planned — not yet executed):** Annual income is visually and mathematically isolated from Net Worth Grand Total.

* **TASK-702: Implement Education Loan Pending Review Warning Banner**
  * **Linked Requirements:** `R-LOAN-001`, `UNRES-LOAN-001`
  * **Action:** Render `[Pending CA Review]` badge and disclaimer row when education loan is present.
  * **Verification (Planned — not yet executed):** Grand total explicitly displays asset total without silently incorporating the loan.

* **TASK-703: Implement Subtotal Rounding Discrepancy Detection & Warning Banner**
  * **Linked Requirements:** `R-CUR-001`, `UNRES-ROUND-001`
  * **Action:** Detect $|S_{display} - S_{conv}| > 0$; render persistent `[Pending CA Review: Subtotal Rounding Discrepancy Detected]` warning banner above tables and in report/PDF.
  * **Verification (Planned — not yet executed):** Discrepant inputs trigger warning banner on screen and in PDF; non-discrepant inputs show no warning.

---

## 9. Phase 8: Certificate Templates & Downloadable PDF Generation
*Goal: Generate pixel-perfect legal certificates and downloadable PDFs.*

* **TASK-801: Implement Student Visa Certificate Renderer**
  * **Linked Requirements:** `SR-REP-001`, `SPEC-TMPL-001`, `UNRES-ROUND-001`
  * **Action:** Dynamic interpolation of CA, Client, Country, Grand Total Words, Summary Table, Loan Review badge, Rounding Discrepancy warning, and Sign-off block.
  * **Verification (Planned — not yet executed):** All template tokens resolve cleanly without unparsed placeholders; warnings display when triggered.

* **TASK-802: Implement Tourist Visa Certificate Renderer**
  * **Linked Requirements:** `SR-REP-001`, `R-APP-001`, `SPEC-TMPL-001`, `UNRES-ROUND-001`
  * **Action:** Dynamic invitee passport table, inviter background paragraph, pronoun resolution (`his/her`), summary table, and discrepancy warning block.
  * **Verification (Planned — not yet executed):** Multi-applicant table renders all entries cleanly; demo watermark appears when active.

* **TASK-803: Implement Downloadable PDF Generator & Print Stylesheet**
  * **Linked Requirements:** `R-PDF-001`, `REC-PRINT-001`
  * **Action:** "Download PDF" button triggers client-side vector PDF generation via `pdfmake`; `@media print` rules format browser print preview.
  * **Verification (Planned — not yet executed):** Generated PDF has proper vector text, clean margins, no sliced table rows, and includes the synthetic demo disclaimer.

---

## 10. Phase 9: Synthetic Demo Data & Verification Testing
*Goal: End-to-end verification and demonstration readiness.*

* **TASK-901: Seed Fictional Demo Profiles & Reset Action**
  * **Linked Requirements:** `R-DEMO-001`, `SPEC-UI-001`
  * **Action:** Implement two 1-click synthetic demo profiles: "Student Visa (US)" and "Tourist Visa (Parents to UK)" with `DEMO — FICTIONAL DATA` badge. Implement "Clear Draft / Start Fresh" reset handler.
  * **Verification (Planned — not yet executed):** Clicking loads complete fictional data; clicking clear resets form and purges `sessionStorage`.

* **TASK-902: Execute Full Test Plan**
  * **Linked Requirements:** `SPEC-TEST-001`
  * **Action:** Execute all manual and automated test cases across calculation, validation, session storage, and PDF export.
  * **Verification (Planned — not yet executed):** 100% of planned test cases executed, evidence captured, and test report generated.
