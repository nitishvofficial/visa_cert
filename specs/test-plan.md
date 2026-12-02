# Master Verification & Test Plan — Project Bala

**Document ID:** `SPEC-TEST-001`  
**Version:** `1.3.0` (Reconciled 42 Unique Tests, Suite Counts & Output State Parity)  
**Status:** Approved for Review (Execution Pending Formal Implementation)  
**Governing Standard:** Spec-Driven Verification  
**Strict Test Policy:** **Every test below is classified as `Planned — not yet executed`. No test shall be reported as passed until the application code is compiled and the test procedure is genuinely executed with supporting logs.**

---

## 1. Overview & Verification Strategy

Project Bala implements a multi-tiered testing strategy to guarantee that mathematical, legal, and UI requirements are verified with zero room for silent regressions:
1. **Tier 1: Domain Unit Tests:** Pure TypeScript unit tests for mathematical conversion, aggregation, half-up rounding, subtotal discrepancy detection, and international amount-in-words generation.
2. **Tier 2: Component & State Tests:** Testing dynamic table row addition/deletion, cross-tab validation guards, conditional form branching, and fictional demo loaders.
3. **Tier 3: End-to-End & Document Export Tests:** Verifying end-to-end wizard completion, `sessionStorage` lifecycle, network isolation, and downloadable vector PDF layout.

---

## 2. Test Cases Specification

### 2.1 Suite 1: Financial Calculation & Rounding (`TC-CALC`)

| Test ID | Requirement | Test Description | Inputs | Expected Output | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-CALC-01** | `R-CUR-001` | Exact integer currency conversion | `Amount INR: 8,450,000`<br>`Rate: 84.50` | `FC: 100000.00` | Planned — not yet executed |
| **TC-CALC-02** | `R-CUR-001` | Standard half-up 2-decimal rounding | `Amount INR: 62,316,508.215`<br>`Rate: 84.50` | `FC: 737473.47` | Planned — not yet executed |
| **TC-CALC-03** | `R-CUR-001` | Non-standard exchange rate precision | `Amount INR: 100,000`<br>`Rate: 105.25 (GBP)` | `FC: 950.12` | Planned — not yet executed |
| **TC-CALC-04** | `R-CUR-001` | Zero amount conversion | `Amount INR: 0`<br>`Rate: 84.50` | `FC: 0.00` | Planned — not yet executed |
| **TC-CALC-05** | `REC-PREC-001` | Elimination of binary floating-point drift | Sum of 10 rows of `0.10` FC | `Sum FC: 1.00` (Not `0.9999999999`) | Planned — not yet executed |
| **TC-CALC-06** | `UNRES-ROUND-001` | One-Cent Rounding Discrepancy (USD) | 3 rows of ₹1,00,000 @ rate 84.50 | $S_{display} = \$3,550.29$<br>$S_{conv} = \$3,550.30$<br>$\Delta = 0.01\text{ USD}$<br>System sets `hasDiscrepancy = true`, formats delta as `$0.01 USD`, triggers pending-review warning | Planned — not yet executed |
| **TC-CALC-07** | `UNRES-ROUND-001` | Zero Rounding Discrepancy (USD) | 2 rows of ₹84,500 @ rate 84.50 | $S_{display} = \$2,000.00$<br>$S_{conv} = \$2,000.00$<br>$\Delta = 0.00\text{ USD}$<br>System sets `hasDiscrepancy = false`; no warning banner rendered | Planned — not yet executed |
| **TC-CALC-08** | `UNRES-ROUND-001` | Multi-Cent Discrepancy in Alternate Currency (GBP) | 5 rows of ₹150,000 @ rate 105.25 | $S_{display} = £7,125.90$<br>$S_{conv} = £7,125.89$<br>$\Delta = 0.01\text{ GBP}$<br>Dynamic currency symbol `£` and code `GBP` used in delta warning | Planned — not yet executed |
| **TC-CALC-09** | `UNRES-ROUND-001` | Larger Multi-Cent Cumulative Discrepancy (EUR) | 12 rows of ₹75,000 @ rate 91.33 | $S_{display} = €9,854.40$<br>$S_{conv} = €9,854.38$<br>$\Delta = 0.02\text{ EUR}$<br>Handles multi-cent delta ($\Delta > 0.01$) without hardcoded cent values | Planned — not yet executed |
| **TC-CALC-10** | `UNRES-ROUND-001` | Three-State Approval Independence Test | Run with inputs from TC-CALC-07 ($\Delta = 0.00$) | Verify: `hasDiscrepancy === false`, BUT `accountingApprovalStatus === 'unresolved'` and `certificateFinalEligibility === 'provisional_only'` (Zero discrepancy does NOT infer CA approval) | Planned — not yet executed |

---

### 2.2 Suite 2: Amount-in-Words Generation (`TC-WORD`)

| Test ID | Requirement | Test Description | Inputs | Expected Output | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-WORD-01** | `R-CUR-001` | Benchmark PDF Page 7 sample | `737473.47 USD` | `"United States Dollars Seven Hundred Thirty-Seven Thousand Four Hundred Seventy-Three and Forty-Seven Cents only"` | Planned — not yet executed |
| **TC-WORD-02** | `R-CUR-001` | Exact integer without cents | `500000.00 USD` | `"United States Dollars Five Hundred Thousand only"` | Planned — not yet executed |
| **TC-WORD-03** | `R-CUR-001` | Single-digit cents formatting | `1234.05 EUR` | `"Euros One Thousand Two Hundred Thirty-Four and Five Cents only"` | Planned — not yet executed |
| **TC-WORD-04** | `R-CUR-001` | British currency with pence | `250.50 GBP` | `"British Pounds Two Hundred Fifty and Fifty Pence only"` | Planned — not yet executed |
| **TC-WORD-05** | `R-CUR-001` | Zero amount words | `0.00 USD` | `"United States Dollars Zero only"` | Planned — not yet executed |

---

### 2.3 Suite 3: Income Separation & Loan Quarantine (`TC-ACCT`)

| Test ID | Requirement | Test Description | Inputs | Expected Output | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-ACCT-01** | `R-INC-001` | Annual income excluded from Net Worth | `Property: ₹50L`<br>`Bank: ₹20L`<br>`Income: ₹15L` | `Total Net Worth: ₹70L`<br>`Annual Income: ₹15L` (Strictly segregated) | Planned — not yet executed |
| **TC-ACCT-02** | `R-LOAN-001` | Education loan quarantined under pending review | `Student Visa`<br>`Loan: ₹25L`<br>`Loan Availed: Yes` | Loan row displays `[Pending CA Review]` badge; loan is not silently merged into asset total | Planned — not yet executed |
| **TC-ACCT-03** | `SR-COND-001` | Loan hidden when toggle is No | `Student Visa`<br>`Loan Availed: No` | Annexure IV is completely hidden and omitted from summary | Planned — not yet executed |
| **TC-ACCT-04** | `SR-COND-001` | Loan hidden in Tourist Visa | `Tourist Visa` | Annexure IV is unconditionally hidden | Planned — not yet executed |

---

### 2.4 Suite 4: Dynamic Annexure Tables & Unbounded Rows (`TC-ANNEX`)

| Test ID | Requirement | Test Description | Inputs | Expected Output | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-ANNEX-01** | `SR-ANNEX-001` | Unbounded dynamic row addition | Add 15 rows to Annexure I | 15 rows rendered, each with unique ID, editable fields, and independent amounts | Planned — not yet executed |
| **TC-ANNEX-02** | `SR-ANNEX-001` | Intermediate row deletion | Create 3 rows (A, B, C); delete row B | Row B removed; Rows A and C retain exact values; subtotal updates instantly | Planned — not yet executed |
| **TC-ANNEX-03** | `SR-CALC-001` | Keystroke conversion reactivity | Type `84500` in INR column (rate 84.50) | Converted column updates to `1,000.00` within $< 16\text{ms}$ | Planned — not yet executed |
| **TC-ANNEX-04** | `SR-TAB-002` | Global exchange rate update propagation | Change rate from 84.50 to 80.00 in Tab 2 | All existing rows in Annexures I–V instantly recalculate to new rate | Planned — not yet executed |

---

### 2.5 Suite 5: Multi-Applicant Dynamic Management (`TC-APP`)

| Test ID | Requirement | Test Description | Inputs | Expected Output | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-APP-01** | `R-APP-001` | Dynamic multi-applicant addition | Add 2 applicants: Father & Mother | Both applicants displayed with Name, Relationship, and Passport No fields | Planned — not yet executed |
| **TC-APP-02** | `R-APP-001` | Applicant deletion without corruption | 3 applicants entered; delete applicant 2 | Applicant 2 removed; Applicant 1 and 3 data completely intact | Planned — not yet executed |
| **TC-APP-03** | `R-APP-001` | Final report multi-applicant rendering | 2 applicants entered | Certificate Page 8 renders clean 2-row invitee passport table | Planned — not yet executed |
| **TC-APP-04** | `SR-TAB-003` | Pronoun resolution based on inviter gender | Inviter Gender: "Female" | Certificate text generates *"her parents"* and *"their Daughter"* | Planned — not yet executed |

---

### 2.6 Suite 6: Browser Tab Session Storage & Privacy (`TC-STORE`)

| Test ID | Requirement | Test Description | Action | Expected Output | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-STORE-01** | `R-STORE-001` | Step-to-step navigation draft retention | Enter data in Tab 1–3; navigate to Tab 5 and back | All data preserved in memory and active draft | Planned — not yet executed |
| **TC-STORE-02** | `R-STORE-001` | In-tab page refresh (`F5`) restoration | Enter draft; hit browser reload | Draft restored completely from `sessionStorage` | Planned — not yet executed |
| **TC-STORE-03** | `R-STORE-001` | Tab closure data termination | Close browser tab; reopen application in new tab | Previous draft is completely gone; clean state rendered; zero `localStorage` data | Planned — not yet executed |
| **TC-STORE-04** | `R-STORE-001` | Quota / storage disabled fallback | Block `sessionStorage` in browser settings | Warning banner displayed; app remains functional in volatile memory | Planned — not yet executed |
| **TC-STORE-05** | `NFR-PRIV-001` | Network isolation & zero external requests | Monitor DevTools Network panel during full certificate flow | Exactly zero HTTP requests to outside CDNs/servers; zero sensitive parameters in URL | Planned — not yet executed |

---

### 2.7 Suite 7: Downloadable Vector PDF & Report Layout (`TC-PDF`)

### 2.7 Suite 7: Downloadable Vector PDF & Report Layout (`TC-PDF`)

| Test ID | Requirement | Test Description | Action | Expected Output | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-PDF-01** | `R-PDF-001`, `R-DEMO-001` | Generating a clearly labeled synthetic demonstration PDF | Generate PDF with demo profile active (`isDemoProfile === true`) | PDF contains running prototype header (`PROVISIONAL PROTOTYPE DEMONSTRATION — NOT A FINAL CA CERTIFICATE`) AND `DEMO — FICTIONAL DATA` watermark | Planned — not yet executed |
| **TC-PDF-02** | `R-PDF-001` | Table pagination & no row slicing | Generate 10-row annexure PDF | Table cleanly splits across pages with repeated header; zero mid-row sliced text | Planned — not yet executed |
| **TC-PDF-03** | `R-PDF-001` | Prototype disclaimer on manual data PDF | Generate PDF from manual inputs (`isDemoProfile === false`) | Running header displays `PROVISIONAL PROTOTYPE DEMONSTRATION — NOT A FINAL CA CERTIFICATE`; `DEMO — FICTIONAL DATA` badge is strictly absent | Planned — not yet executed |
| **TC-PDF-04** | `R-UDIN-001` | Manual UDIN inclusion | Enter UDIN `26123456AAAA123456` | Appears accurately in signature block labeled `UDIN (Manual Entry - Unverified)` | Planned — not yet executed |
| **TC-PDF-05** | `UNRES-ROUND-001`, `R-PDF-001` | Generating a PDF with a rounding discrepancy warning | Generate PDF when $\Delta > 0$ (e.g. TC-CALC-06 inputs) | PDF summary table includes prominent warning banner with calculated delta formatted in destination currency; PDF generation is NOT blocked | Planned — not yet executed |
| **TC-PDF-06** | `R-LOAN-001`, `R-PDF-001` | Generating a PDF when education-loan rule is unresolved | Generate PDF for Student Visa with loan availed | PDF summary displays quarantined loan table labeled `[Pending CA Review]`, excluded from confirmed assets; PDF generation completes successfully without blocking | Planned — not yet executed |
| **TC-PDF-07** | `R-PDF-001` | Ensuring no prototype output falsely claims CA approval or final certification | Inspect PDF document metadata, headers, footers, body text, and preview screen | Zero claims of statutory CA approval, ICAI validation, or legal visa clearance; document explicitly states it is an unverified demonstration draft | Planned — not yet executed |

---

### 2.8 Suite 8: Fictional Demonstration Profiles (`TC-DEMO`)

| Test ID | Requirement | Test Description | Action | Expected Output | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-DEMO-01** | `R-DEMO-001` | Load Student Visa Fictional Profile | Click "Load Demo: Student Visa (US)" | Wizard populates with fictional student, US destination, USD currency, and demo badge | Planned — not yet executed |
| **TC-DEMO-02** | `R-DEMO-001` | Load Tourist Visa Fictional Profile | Click "Load Demo: Tourist Visa (UK)" | Wizard populates with fictional parents, UK destination, GBP currency, and demo badge | Planned — not yet executed |
| **TC-DEMO-03** | `R-DEMO-001` | Clear Draft / Reset Action | Click "Clear Draft / Start Fresh" and confirm | All form fields reset to blank defaults; `sessionStorage` purged; user returned to S1 | Planned — not yet executed |

---

## 3. Test Suite Count & Reconciliation Summary

| Suite # | Suite ID | Functional Area | Unique Test Case IDs | Test Count |
| :---: | :--- | :--- | :--- | :---: |
| 1 | `TC-CALC` | Financial Calculation & Rounding | `TC-CALC-01` through `TC-CALC-10` | 10 |
| 2 | `TC-WORD` | Amount-in-Words Generation | `TC-WORD-01` through `TC-WORD-05` | 5 |
| 3 | `TC-ACCT` | Income Separation & Loan Quarantine | `TC-ACCT-01` through `TC-ACCT-04` | 4 |
| 4 | `TC-ANNEX` | Dynamic Annexure Tables & Rows | `TC-ANNEX-01` through `TC-ANNEX-04` | 4 |
| 5 | `TC-APP` | Multi-Applicant Dynamic Management | `TC-APP-01` through `TC-APP-04` | 4 |
| 6 | `TC-STORE`| Browser Session Storage & Privacy | `TC-STORE-01` through `TC-STORE-05` | 5 |
| 7 | `TC-PDF` | Downloadable Vector PDF & Layout | `TC-PDF-01` through `TC-PDF-07` | 7 |
| 8 | `TC-DEMO` | Fictional Demonstration Profiles | `TC-DEMO-01` through `TC-DEMO-03` | 3 |
| **Total** | **8 Suites** | **Master Specification Verification Baseline** | **42 Unique Test Cases** | **42** |

---

## 4. Requirement Traceability Matrix (RTM)

| Requirement ID | Description | Planned Tasks | Verification Test Cases | Execution Status |
| :--- | :--- | :--- | :--- | :--- |
| `SR-AUTH-001` | Guest & Login/Signup Prompt | `TASK-302`, `TASK-402` | `TC-STORE-03` | Planned — not yet executed |
| `SR-CERT-001` | Certificate Selection (Student vs Tourist) | `TASK-302` | `TC-ACCT-03`, `TC-ACCT-04` | Planned — not yet executed |
| `SR-TAB-001` | CA Details Form | `TASK-501` | `TC-PDF-04` | Planned — not yet executed |
| `SR-TAB-002` | Currency & Exchange Rate | `TASK-502` | `TC-CALC-01`, `TC-ANNEX-04` | Planned — not yet executed |
| `SR-TAB-003` | Client Details Form Branching | `TASK-503`, `TASK-504` | `TC-APP-01`, `TC-APP-04` | Planned — not yet executed |
| `SR-TAB-004` | Sources of Funds Annexures I–V | `TASK-601`, `TASK-602` | `TC-ANNEX-01`, `TC-ANNEX-02` | Planned — not yet executed |
| `SR-ANNEX-001`| Unbounded Dynamic Rows | `TASK-601` | `TC-ANNEX-01`, `TC-ANNEX-02` | Planned — not yet executed |
| `SR-CALC-001` | Automatic FC Calculation | `TASK-201`, `TASK-601` | `TC-CALC-01`, `TC-ANNEX-03` | Planned — not yet executed |
| `SR-COND-001` | Conditional Loan Annexure IV | `TASK-503`, `TASK-603` | `TC-ACCT-03`, `TC-ACCT-04` | Planned — not yet executed |
| `SR-SUM-001`  | Summary Table Generation | `TASK-202`, `TASK-701` | `TC-ACCT-01`, `TC-ACCT-02` | Planned — not yet executed |
| `SR-REP-001`  | Full Certificate Text Rendering | `TASK-801`, `TASK-802` | `TC-PDF-01`, `TC-PDF-03`, `TC-WORD-01` | Planned — not yet executed |
| `R-INC-001`   | Annual Income Separation | `TASK-202`, `TASK-701` | `TC-ACCT-01` | Planned — not yet executed |
| `R-LOAN-001`  | Education Loan Quarantine Banner | `TASK-202`, `TASK-702` | `TC-ACCT-02`, `TC-PDF-06` | Planned — not yet executed |
| `R-APP-001`   | Dynamic Tourist Multi-Applicants | `TASK-504`, `TASK-802` | `TC-APP-01`, `TC-APP-02`, `TC-APP-03` | Planned — not yet executed |
| `R-CUR-001`   | 2-Decimal Precision & Cents Words | `TASK-201`, `TASK-203` | `TC-CALC-01`, `TC-CALC-02`, `TC-CALC-03`, `TC-CALC-04`, `TC-WORD-01`, `TC-WORD-02`, `TC-WORD-03`, `TC-WORD-04`, `TC-WORD-05` | Planned — not yet executed |
| `REC-PREC-001`| Decimal Precision Math Engine | `TASK-201` | `TC-CALC-05` | Planned — not yet executed |
| `UNRES-ROUND-001` | Rounding Discrepancy Detection & Warning | `TASK-202`, `TASK-703` | `TC-CALC-06`, `TC-CALC-07`, `TC-CALC-08`, `TC-CALC-09`, `TC-CALC-10`, `TC-PDF-05` | Planned — not yet executed |
| `R-PDF-001`   | Downloadable Formatted Vector PDF & Output States | `TASK-803` | `TC-PDF-01`, `TC-PDF-02`, `TC-PDF-03`, `TC-PDF-05`, `TC-PDF-06`, `TC-PDF-07` | Planned — not yet executed |
| `R-UDIN-001`  | Flexible Manual UDIN Entry | `TASK-501` | `TC-PDF-04` | Planned — not yet executed |
| `R-STORE-001` | Browser Tab Session Storage (`sessionStorage`) | `TASK-301` | `TC-STORE-01`, `TC-STORE-02`, `TC-STORE-03`, `TC-STORE-04`, `TC-STORE-05` | Planned — not yet executed |
| `R-DEMO-001`  | Fictional Demo Profiles & Clear Reset | `TASK-901` | `TC-DEMO-01`, `TC-DEMO-02`, `TC-DEMO-03` | Planned — not yet executed |
