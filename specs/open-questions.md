# Open Questions & Business Rules Register — Project Bala

**Document ID:** `SPEC-QUES-001`  
**Version:** `1.0.0`  
**Status:** Open for CA & Project Owner Review  
**Governing Principle:** Do not invent answers to accounting or legal questions. Isolate unresolved rules behind defensive software safeguards.

---

## 1. Overview

This register tracks all unresolved business rules, accounting ambiguities, and legal formatting decisions. Each item specifies why the question matters, who must decide, how the prototype currently behaves defensively, and whether it blocks final certificate generation.

---

## 2. Open Questions Register

### Q-01: Accounting Classification of Sanctioned Education Loans
* **Tracking ID:** `UNRES-LOAN-001`
* **Affected Requirements:** `SR-TAB-004`, `R-LOAN-001`, `SPEC-CALC-001`
* **The Question:** In a Student Visa Certificate of Financial Capacity, should a sanctioned education loan:
  1. Add to the family's total available financial capacity (since it represents guaranteed liquid funding for tuition)?
  2. Deduct as a financial liability from total family net worth?
  3. Be reported strictly as a separate standalone funding annexure without being added to or deducted from family assets?
* **Why it Matters:** A loan is legally a liability on a personal balance sheet, but immigration authorities treat approved education loans as prime evidence of study funding. Applying the wrong accounting convention could lead to visa officer rejection or ICAI regulatory critique* **Who Must Decide:** Practicing Chartered Accountant (CA).
* **Current Prototype Defensive Behavior (`R-LOAN-001`):** The system isolates the loan into a quarantined section labeled `[Pending Final CA Accounting Classification]`. The prototype displays the confirmed asset total and displays the loan figure separately, preventing any unapproved calculation from being presented as final.
* **Blocking Status:** **Blocks final financial capacity calculation and final certificate issuance.** Does **not** block prototype development of the loan input form, dynamic annexure table, or synthetic demonstration.

---

### Q-02: Presentation Format of Annual Family Income in the Final Report
* **Tracking ID:** `UNRES-INC-001`
* **Affected Requirements:** `SR-TAB-004`, `R-INC-001`, `SPEC-TMPL-001`
* **The Question:** Per approved decision `R-INC-001`, Annual Income (Annexure III) is separated from the Net Worth total. In the final printed certificate, does the CA prefer:
  1. A separate "Annual Family Income" table immediately following the Net Worth table on the primary certificate page?
  2. Annual Income reported exclusively within the secondary "Financial Data Questionnaire" annexure?
* **Why it Matters:** Clear visual separation ensures immigration visa officers do not confuse annual recurring income with cumulative capital assets.
* **Who Must Decide:** Practicing Chartered Accountant (CA).
* **Current Prototype Defensive Behavior:** Renders a distinct secondary table titled *"Annual Family Income (P&L Reference)"* immediately below the Net Worth summary table.
* **Blocking Status:** Non-blocking for prototype; final template layout subject to CA approval.

---

### Q-03: Dynamic Country Substitution in Statutory CA Note 4
* **Tracking ID:** `UNRES-NOTE-001`
* **Affected Requirements:** `SR-REP-001`, `SPEC-TMPL-001`
* **The Question:** On Page 7 of `Project Bala.pdf`, Note 4 reads:
  > *"4. This certificate is issued at the request of the applicant/family solely for the purpose of demonstrating financial capacity in connection with the proposed higher studies in the United States of America..."*
  Can we confirm that the phrase *"the United States of America"* must be dynamically replaced with the destination country selected in Tab 2 (e.g. *"United Kingdom"*, *"Canada"*, *"Australia"*), or is Note 4 intended to have jurisdiction-specific legal phrasing?
* **Why it Matters:** Generating a certificate for a student traveling to Germany that still references the United States in Note 4 would be an immediate embarrassment and grounds for visa refusal.
* **Who Must Decide:** Project Owner & CA.
* **Current Prototype Working Behavior:** Dynamically injects `{{currency.proposedCountryOfVisit}}` with explicit adaptation tag.
* **Blocking Status:** Blocks final legal certificate signing; non-blocking for prototype demonstration.

---

### Q-04: Note 1 Rounding Disclaimer vs. Cents Representation
* **Tracking ID:** `UNRES-NOTE-002`
* **Affected Requirements:** `SR-REP-001`, `R-CUR-001`, `SPEC-CALC-001`
* **The Question:** Note 1 in the source PDF states: *"amounts are rounded off to nearest units of denomination"*, yet the sample text explicitly shows cents: *"Ex-USD 737,473.47 (...and Forty-Seven Cents only)"*. Does the CA wish Note 1 to be amended to:
  > *"1. Exchange rate of Rs. [X] has been considered for the preparation of this report and foreign currency amounts are rounded off to two decimal places."*
* **Why it Matters:** Consistency between legal disclaimers and the numbers displayed in the body of the certificate.
* **Who Must Decide:** Practicing Chartered Accountant (CA).
* **Current Prototype Working Behavior:** Preserves literal source text in baseline template; flags conflict for CA determination.
* **Blocking Status:** Blocks final legal certificate sign-off; non-blocking for prototype demonstration.

---

### Q-05: Single vs. Multiple Passport Entries for Student Visa
* **Tracking ID:** `UNRES-PASS-001`
* **Affected Requirements:** `SR-TAB-003`, `R-APP-001`
* **The Question:** In the Student Visa workflow, does the certificate ever require passport details of co-sponsors (e.g., Father or Mother) alongside the student's passport number, or is the student's passport solely sufficient?
* **Why it Matters:** If co-sponsor passports are required, the Student Client form would need a sponsor table similar to the Tourist Visa invitee table.
* **Who Must Decide:** Practicing Chartered Accountant (CA).
* **Current Prototype Working Behavior:** Captures single passport for student applicant; sponsor relationships are captured as names.
* **Blocking Status:** Non-blocking for prototype.

---

### Q-06: Direct Foreign Asset Holdings
* **Tracking ID:** `UNRES-ASSET-001`
* **Affected Requirements:** `SR-TAB-004`, `SPEC-CALC-001`
* **The Question:** The source PDF specifies that all assets are entered in INR and converted to Foreign Currency via the exchange rate. What if the applicant's family already holds assets denominated directly in foreign currency (e.g., a US bank account or foreign shares)?
* **Why it Matters:** If direct foreign assets exist, entering them in INR requires manual reverse conversion by the user, risking double rounding.
* **Who Must Decide:** Project Owner / CA.
* **Current Prototype Working Behavior:** Standard INR-to-FC conversion as specified in `Project Bala.pdf`.
* **Blocking Status:** Out of scope for Phase 1 prototype; queued for Phase 2 backlog.

---

### Q-07: Subtotal Rounding Dilemma (Sum of Rounded vs. Round of Sums)
* **Tracking ID:** `UNRES-ROUND-001`
* **Affected Requirements:** `R-CUR-001`, `SPEC-CALC-001`, `SPEC-DATA-001`, `SPEC-TMPL-001`
* **The Question:** When summing multiple converted rows in an annexure, a 1-cent discrepancy can arise between:
  * **Approach A (Display Addition Integrity):** Subtotal equals the exact sum of the rounded numbers displayed in that table column.
  * **Approach B (Underlying Conversion Integrity):** Subtotal equals the total INR sum divided by the exchange rate and then rounded.
  Which convention does the CA expect on official visa certificates?
* **Why it Matters:** If a visa officer manually sums the numbers printed in the column, Approach B may show a 1-cent variance due to cumulative decimal fractions. Conversely, Approach A deviates slightly from dividing the total INR balance.
* **Who Must Decide:** Practicing Chartered Accountant (CA).
* **Current Prototype Defensive Behavior (`UNRES-ROUND-001`):** Uses Approach B as a **provisional prototype calculation policy only** (neither approach is approved as final). The system explicitly models three distinct states:
  1. *Numerical Discrepancy:* `hasDiscrepancy: boolean` based on exact decimal difference $\Delta = |S_{display} - S_{conv}|$.
  2. *Accounting Approval:* `accountingApprovalStatus: 'unresolved'`. Zero numerical discrepancy ($\Delta == 0$) does **not** imply CA policy approval.
  3. *Certificate Final Eligibility:* `certificateFinalEligibility: 'provisional_only'`.
  When $\Delta > 0$, an explicit warning banner with the dynamic delta formatted in the active currency code/symbol is displayed on screen, in the summary, and in the PDF output. The software is structurally prevented from presenting any provisional total as final.
* **Blocking Status:** **Blocks final financial calculation approval and final certificate presentation/issuance.** Does **not** block prototype development of tables, formulas, or demonstration UI.

---

### Q-08: Tourist Visa Applicant Relationship Wording (Non-Parents)
* **Tracking ID:** `UNRES-REL-001`
* **Affected Requirements:** `SR-REP-001`, `R-APP-001`, `SPEC-TMPL-001`
* **The Question:** On PDF Page 8, the template literally reads: *"Name of the inviter is inviting his/her (...) parents, Name of the applicant/applicants..."*. What legal phrasing should be used when applicants are not parents (e.g., spouse, sibling, child, business associate)?
* **Why it Matters:** If a client is visiting a sibling or friend, generating a certificate that says "parents" is legally incorrect.
* **Who Must Decide:** Practicing Chartered Accountant (CA).
* **Current Prototype Working Behavior:** Generates dynamic relationship description (e.g. *"his parents"*, *"her brother"*, *"his spouse"*).
* **Blocking Status:** Non-blocking for prototype.
