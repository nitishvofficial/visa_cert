# Project Bala — Unresolved CA Review Items (Accounting & Legal)

**Audit Date:** 2026-11-29  
**Governing Standard:** Software defects live separately in [`IMPLEMENTATION_GAP_REPORT.md`](file:///E:/project2/CA/IMPLEMENTATION_GAP_REPORT.md). This document isolates **accounting and legal policy questions** that require explicit decision by a practicing Chartered Accountant. **None of these decisions have been resolved or assumed approved.**

---

## Practicing CA Decision Queue (8 Open Items)

- [ ] **1. Education Loan Classification (`UNRES-LOAN-001`)**
  - *Question:* For Student Visa Financial Capacity Certificates, should a sanctioned education loan (Annexure IV) be (a) presented solely as a standalone quarantined schedule, (b) added to available liquid capacity, or (c) deducted as a balance-sheet liability?
  - *Current Provisional Software Behavior:* Strictly isolated under `pending_ca_review`; never added to or deducted from Net Worth.

- [ ] **2. Annual Income Presentation (`UNRES-INC-001`)**
  - *Question:* While Annual Family Income (Annexure III) is strictly excluded from capital Net Worth (`R-INC-001`), should it appear as a separate P&L table on the primary certificate page or exclusively inside supporting questionnaire schedules?
  - *Current Provisional Software Behavior:* Rendered in a clearly labeled segregated table (`ANNUAL FAMILY INCOME (P&L REFERENCE — EXCLUDED FROM NET WORTH PER R-INC-001)`).

- [ ] **3. Dynamic Destination Country Substitution in Legal Clauses (`UNRES-NOTE-001`)**
  - *Question:* Blueprint Page 7 Note 4 and Page 9 literally mention *"the United States of America"* / *"United States"*. Approve dynamically injecting the selected destination country across all target visa jurisdictions (`UK`, `Canada`, `Australia`, Schengen, etc.), or provide country-specific legal wording?
  - *Current Provisional Software Behavior:* Injects `proposedCountryOfVisit` with visible `[ADAPTATION - PENDING CA APPROVAL per UNRES-NOTE-001]` marker.

- [ ] **4. Note 1 Rounding Disclaimer Wording (`UNRES-NOTE-002`)**
  - *Question:* Blueprint Notes 1 literally say *"rounded off to nearest units of denomination"*, whereas the Page 7 example prints two-decimal cents (`Ex-USD 737,473.47`). Approve amending Note 1 to *"rounded off to two decimal places"* so disclaimer matches printed figures?
  - *Current Provisional Software Behavior:* Displays two-decimal wording tagged `[Note 1 wording adaptation per UNRES-NOTE-002 — pending final CA confirmation]`.

- [ ] **5. Student Visa Co-Sponsor Passports (`UNRES-PASS-001`)**
  - *Question:* Does the Student Visa certificate ever require capturing passport numbers of co-sponsoring parents/guardians alongside the student's passport?
  - *Current Software Behavior:* Captures student applicant passport only; sponsor names and relationships are text fields.

- [ ] **6. Direct Foreign-Currency Asset Holdings (`UNRES-ASSET-001`)**
  - *Question:* If a family already holds overseas assets denominated in foreign currency (e.g., USD account or foreign stocks), should Phase 2 allow direct FC entry without INR conversion to prevent double-rounding?
  - *Current Software Behavior:* Out of scope for Phase 1; all rows accept INR and convert using active exchange rate.

- [ ] **7. Subtotal Rounding Policy (`UNRES-ROUND-001` — Approach A vs. Approach B)**
  - *Question:* When summing individually rounded rows ($S_{display}$) differs from dividing total unrounded INR by exchange rate ($S_{conv}$) by `$0.01+`, which figure is binding for ICAI certification?
  - *Current Provisional Software Behavior:* Uses Approach B ($S_{conv}$) provisionally, computes exact decimal $\Delta$, triggers visible warning banner when $\Delta > 0$, and locks `accountingApprovalStatus: 'unresolved'` and `certificateFinalEligibility: 'provisional_only'` (even when $\Delta = 0.00$).

- [ ] **8. Tourist Visa Non-Parent Invitee Relationship Wording (`UNRES-REL-001`)**
  - *Question:* Confirm statutory wording when tourist applicants are siblings, spouses, or children rather than parents (also resolve inverse phrasing for *"to visit their Son/Daughter"* in [`certificate-builders.ts`](file:///E:/project2/CA/src/domain/templates/certificate-builders.ts#L165-L188)).
  - *Current Software Behavior:* Dynamically lists applicant relationships (`father and sister`, etc.) in invitation paragraph, but still uses `"Son"/"Daughter"` in return-visit sentence.
