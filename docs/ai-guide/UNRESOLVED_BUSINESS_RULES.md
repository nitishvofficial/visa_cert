---
document_id: visacert-ai-kb-unresolved-rules
title: VisaCert Studio — Unresolved Business Rules Register (UNRES-*)
category: compliance, unresolved_rules
rag_ingestion_order: 2
related_docs:
  - VISACERT_AI_KNOWLEDGE_BASE.md
  - knowledge/09_financial_calculations.md
  - knowledge/12_review_and_approval.md
  - knowledge/14_pdf_and_udin.md
---

# Unresolved Business Rules Register (`UNRES-*`)

> **Compliance Notice:** All eight rules listed below are **PENDING CA APPROVAL**. VisaCert Studio does **not** assume CA decisions, resolve statutory ambiguities silently, or permit AI guidance to override these gates. Where a rule affects calculations or legal wording, the software enforces defensive safeguards until an authorized Chartered Accountant confirms the treatment.

---

## Summary Table of All 8 Unresolved Rules

| Rule ID | Title | Current Provisional Software Behavior | Approval / Final Export Impact | Status |
|---|---|---|---|---|
| `UNRES-LOAN-001` | Education Loan Classification (Annexure IV) | Strictly quarantined under `pending_ca_review`; never added to or deducted from Net Worth (`I + II + V`). | Blocks final financial capacity classification without CA review (`Pending CA Review`). | **PENDING CA APPROVAL** |
| `UNRES-ROUND-001` | Subtotal Rounding Policy (Approach A vs. Approach B) | Computes exact $\Delta = \|S_{display} - S_{conv}\|$; uses Approach B provisionally; forces explicit CA confirmation if $\Delta > 0$. | Blocks CA Approval & Final Export if $\Delta > 0$ and unconfirmed. | **PENDING CA APPROVAL** |
| `UNRES-NOTE-001` | Dynamic Destination Country Substitution in Statutory Notes | Dynamically injects selected `proposedCountryOfVisit` with visible `[ADAPTATION - PENDING CA APPROVAL per UNRES-NOTE-001]` marker. | Blocks CA Approval & Final Export (`UNRES-NOTE-001`) until `statutoryWordingStatus == 'confirmed'`. | **PENDING CA APPROVAL** |
| `UNRES-NOTE-002` | Note 1 Rounding Disclaimer Wording | Displays two-decimal wording tagged `[Note 1 wording adaptation per UNRES-NOTE-002 — pending final CA confirmation]`. | Gated alongside `UNRES-NOTE-001` until explicit CA wording confirmation. | **PENDING CA APPROVAL** |
| `UNRES-INC-001` | Annual Family Income Presentation Format | Displays Annexure III in a segregated P&L table (`Excluded from Net Worth per R-INC-001`). | Non-blocking for draft generation; final layout subject to CA preference. | **PENDING CA APPROVAL** |
| `UNRES-PASS-001` | Student Visa Co-Sponsor Passport Numbers | Captures passport number for the student applicant only; parent/sponsor names and relationships are text fields. | Non-blocking for draft generation; schema extension pending CA decision. | **PENDING CA APPROVAL** |
| `UNRES-ASSET-001` | Direct Foreign-Currency Asset Holdings | All annexure entries accept INR amounts and convert via `exchangeRateINR` (direct FC entry not implemented). | Non-blocking in current phase; deferred pending CA decision. | **PENDING CA APPROVAL** |
| `UNRES-REL-001` | Tourist Visa Non-Parent Invitee Relationship Wording | Dynamically lists relationships (`father`, `sister`, `spouse`) in invitation text; return-visit sentence still uses `Son`/`Daughter` based on inviter gender. | Non-blocking for draft; CA should review notes/wording before finalization for non-parent invitees. | **PENDING CA APPROVAL** |

---

## Detailed Rule Specifications

### 1. `UNRES-LOAN-001` — Education Loan Classification (`PENDING CA APPROVAL`)
- **What it means:** Whether a sanctioned Education Loan in Annexure IV for a Student Visa should (a) be shown strictly as a standalone quarantined schedule, (b) add to available liquid capacity for tuition/living expenses, or (c) deduct as a liability from family Net Worth.
- **Why it is unresolved:** Under balance-sheet principles a loan is a liability, yet visa officers often evaluate sanctioned education loan letters as dedicated study funding. Choosing the wrong convention without CA sign-off risks ICAI regulatory critique or visa refusal.
- **Current Software Behavior:** Isolated under `loanStatus: 'pending_ca_review'` and displayed in a separate quarantined section (`SANCTIONED EDUCATION LOAN FACILITY (QUARANTINED — PENDING CA REVIEW PER R-LOAN-001)`). Never automatically added to or subtracted from Confirmed Net Worth (`Annexures I + II + V`).

### 2. `UNRES-ROUND-001` — Subtotal Rounding Policy (`PENDING CA APPROVAL`)
- **What it means:** Whether the authoritative foreign-currency Net Worth on the certificate follows **Approach A** (exact sum of rounded individual rows displayed in the annexure tables, $S_{display}$) or **Approach B** (total unrounded Effective INR divided by exchange rate, rounded half-up to 2 decimal places, $S_{conv}$).
- **Why it is unresolved:** When multiple rows have fractional cents, $S_{display}$ and $S_{conv}$ can differ by `$0.01+` (for example, `$130,177.52` row sum vs `$130,177.51` aggregate).
- **Current Software Behavior:**
  - Uses **Approach B** provisionally (`TOTAL PROVISIONAL ASSETS (NET WORTH — APPROACH B)`).
  - Never masks the delta or alters any asset value by `$0.01`.
  - Tracks Three-State Independence on the frontend (`hasDiscrepancy`, `accountingApprovalStatus: 'unresolved'`, `certificateFinalEligibility: 'provisional_only'`) and raises the **`UNRES-ROUND-001`** hard blocker on the backend whenever $\Delta > 0$ until a CA explicitly checks `roundingPolicyConfirmed`.

### 3. `UNRES-NOTE-001` — Dynamic Destination Country Substitution (`PENDING CA APPROVAL`)
- **What it means:** Whether the static destination country wording from source reference templates (*"the United States of America"* / *"United States"*) may be dynamically replaced with the applicant's selected `proposedCountryOfVisit` (e.g., `Canada`, `United Kingdom`, `Germany`, `Australia`) or requires country-specific legal clauses.
- **Current Software Behavior:** Substitutes `proposedCountryOfVisit` while keeping `[ADAPTATION - PENDING CA APPROVAL per UNRES-NOTE-001]` visibly attached to statutory notes. Approval & Final Export are blocked (`UNRES-NOTE-001`) until `statutoryWordingStatus == 'confirmed'` and `statutoryWordingConfirmed == true`.

### 4. `UNRES-NOTE-002` — Note 1 Rounding Disclaimer Wording (`PENDING CA APPROVAL`)
- **What it means:** Source Note 1 wording literally says *"rounded off to nearest units of denomination"*, whereas the benchmark certificate prints two-decimal cents (`Ex-USD 737,473.47`). Needs CA confirmation to permanently amend Note 1 to *"rounded off to two decimal places"*.
- **Current Software Behavior:** Displays *"rounded off to two decimal places. [Note 1 wording adaptation per UNRES-NOTE-002 — pending final CA confirmation]"* and blocks CA approval alongside `UNRES-NOTE-001` until explicitly confirmed.

### 5. `UNRES-INC-001` — Annual Family Income Presentation Format (`PENDING CA APPROVAL`)
- **What it means:** While Annual Family Income (Annexure III) is permanently excluded from capital Net Worth (`R-INC-001`), CAs must decide whether it belongs in a secondary summary table on the main certificate page or solely inside supporting questionnaire schedules.
- **Current Software Behavior:** Renders a clearly segregated table (`ANNUAL FAMILY INCOME (P&L REFERENCE — EXCLUDED FROM NET WORTH PER R-INC-001)`).

### 6. `UNRES-PASS-001` — Student Visa Co-Sponsor Passports (`PENDING CA APPROVAL`)
- **What it means:** Whether Student Visa certificates ever require passport numbers for co-sponsoring parents/guardians in addition to the student applicant's passport.
- **Current Software Behavior:** Captures only the student applicant's passport number (`StudentVisaClientDetails`); sponsor name (`relativeName`) and relationship prefix (`S/o`, `D/o`, `W/o`) are text inputs.

### 7. `UNRES-ASSET-001` — Direct Foreign-Currency Asset Holdings (`PENDING CA APPROVAL`)
- **What it means:** Whether families holding existing overseas foreign-currency accounts or foreign investments should be allowed to enter foreign currency directly without first entering INR (avoiding double conversion rounding).
- **Current Software Behavior:** Not implemented; all financial rows require `amountINR` and convert using `exchangeRateINR`.

### 8. `UNRES-REL-001` — Tourist Visa Non-Parent Invitee Relationship Wording (`PENDING CA APPROVAL`)
- **What it means:** Confirmation of appropriate legal wording when Tourist Visa applicants are siblings, spouses, children, or friends rather than parents of the host inviter abroad.
- **Current Software Behavior:** Invitation sentence dynamically formats relationships (`his parents`, `her brother`, etc.), while the return-visit sentence still reads *"to visit their Son/Daughter"* based on `inviterGender`. CAs preparing certificates for non-parent visitors can edit wording via **Certificate Notes** in Step 7 (which preserves audit history and invalidates prior approvals for re-review).
