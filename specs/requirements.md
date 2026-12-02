# Requirements Specification — Project Bala

**Document ID:** `SPEC-REQ-001`  
**Version:** `1.0.0` (Phase 1: Formal Specifications)  
**Status:** Approved for Review  
**Primary Source:** `Project Bala.pdf` (Handwritten notes & typed sample certificates dated 02/10/2026)  
**Project Owner Decisions:** Approved on 2026-10-17  

---

## 1. Executive Summary & Business Context

Chartered Accountants (CAs) in India frequently prepare certified net worth and financial capacity certificates for clients applying for international visas:
1. **Student Visa — Certificate of Financial Capacity:** Demonstrates that the student's family has sufficient liquid assets, property, and funding to cover tuition and living expenses abroad.
2. **Tourist Visa — Net Worth Certificate:** Proves the financial standing, ties to India, and funding adequacy of applicants (frequently parents visiting their children abroad) for leisure, family visits, or convocation ceremonies.

Currently, CAs compile these certificates manually in Word or Excel. This workflow is labor-intensive, prone to arithmetic and currency conversion errors, and lacks standard formatting.

**Project Bala** is a browser-based financial certificate generation application that automates data collection via a 5-step wizard, performs deterministic multi-currency calculations, generates summaries, and outputs downloadable, print-ready, professional certificates.

---

## 2. Classification Taxonomy for Requirements

Every requirement in this specification is categorized under one of four unambiguous classes:

| Class | Definition |
| :--- | :--- |
| **Source Requirement (SR)** | Explicitly documented in `Project Bala.pdf`. |
| **Owner-Approved Requirement (OAR)** | Formally decided and approved by the project owner in Phase 1 directives. |
| **Recommendation (REC)** | Proposed architectural or engineering standard requiring approval if it changes scope. |
| **Unresolved Business Rule (UNRES)** | Ambiguity or accounting decision requiring explicit Chartered Accountant confirmation. |

---

## 3. Actors & User Roles

* **ACT-01: Practicing Chartered Accountant (CA):** ICAI member who signs the certificate, provides Membership No, FRN, and enters the mandatory UDIN.
* **ACT-02: CA Article / Office Staff:** Prepares the client details, enters property/bank data, and generates the draft for CA review.
* **ACT-03: Guest User:** Uses the application on a one-off basis without logging in; data is restricted to an in-memory session.

---

## 4. Source Requirements (SR) — Directly from `Project Bala.pdf`

### SR-AUTH-001: Access Modes & Save Prompt
* **Source:** Page 1: *"1st user needs to login/signup/continue as a guest. prompt: sign up now to save your information for future usage."*
* **Priority:** High
* **Requirement:** The application entry point must allow users to choose between Login, Sign Up, or Continue as Guest. A prominent prompt must inform guest users that signing up will save information for future use.

### SR-CERT-001: Certificate Format Selection
* **Source:** Page 1: *"select the desired certificate format: 2 Tabs -> Student visa Application Certificate / Net worth certificate for tourist visa."*
* **Priority:** High
* **Requirement:** The user must be able to select between two distinct certificate workflows from the landing/dashboard page.

### SR-TAB-001: CA Details Section
* **Source:** Page 1: *"CA Details Tab: a. Name of the CA signing the certificate, b. Capacity -> dropdown (Individual capacity / As a partner of a firm), c. Membership Number, d. Registered address of the firm, e. Date of Report, f. FRN, g. Place."*
* **Priority:** High
* **Requirement:** A dedicated section capturing all statutory signing details of the CA and firm.

### SR-TAB-002: Currency & Exchange Rate Section
* **Source:** Page 2: *"Currency details: a. Proposed country of visit -> dropdown {data dump}, b. Currency used in the selected country -> dropdown {check the possibility of automation based on above selection}, c. Exchange rate -> Manual editable field, d. Display -> {currency selected in b} = INR given manually in c."*
* **Priority:** High
* **Requirement:** Captures the destination country, suggests or selects the target foreign currency, accepts a manual exchange rate, and dynamically displays the conversion factor.

### SR-TAB-003: Client Details Section (Branching)
* **Source:** Pages 2–3.
* **Priority:** High
* **Requirement:** Form fields must branch based on the certificate type selected:
  * **Student Visa:** Applicant Name, relationship prefix (`S/o`, `D/o`, `W/o`), Father/Husband Name, Address, Passport Number, Education Loan Availed toggle (`Yes`/`No`).
  * **Tourist Visa:** Name of applicant(s), Address, Name of inviter, Gender of inviter (deduced from Page 8 *"his/her parents"*), Relationship with inviter, Address of inviter abroad, Purpose of visit (`Tourist visa`, `Convocation ceremony`, `Others`), Inviter employment status & details (Designation, Company Name, Address) OR student status & details (College Name, Address, Course), Passport numbers of applicants.

### SR-TAB-004: Sources of Funds Annexures
* **Source:** Pages 3–5.
* **Priority:** High
* **Requirement:** Tab 4 must contain five distinct financial annexures:
  * **Annexure I: Immovable Property of the Family:** Particulars (dropdown + add row), Measurement, Address, Held in name of, Relationship with applicant (`Self`, `Mother`, `Father`, etc.), Amount (INR), Amount (Foreign Currency).
  * **Annexure II: Bank Balances:** Particulars dropdown (`Fixed deposit`, `Savings acc. balance`, `Current account balance`), Amount (INR), Amount (Foreign Currency).
  * **Annexure III: Annual Income of the Family:** Particulars dropdown (`Gross Total income`, `Rental Income`, `Salary income`, `Agricultural income`, `Income from business/profession`, `Others specify`), Amount (INR), Amount (Foreign Currency).
  * **Annexure IV: Education Loan:** Bank Name, Account Number, Branch, Loan held in name of, Amount (INR), Amount (Foreign Currency).
  * **Annexure V: Family Savings:** Particulars dropdown (`Gold held in name of, qty`, `LIC policy held in name of, acc number, Insurer company name`, `PF balance, acc number`, `Shares if any`, `Others specify`), Amount (INR), Amount (Foreign Currency).

### SR-ANNEX-001: Unbounded Dynamic Rows
* **Source:** Page 4: *"For annexures don't place any restrictions on the no. of rows to be added."*
* **Priority:** High
* **Requirement:** All five annexure tables must allow unlimited row additions and deletions.

### SR-CALC-001: Automatic Foreign Currency Calculation
* **Source:** Page 3: *"Once the INR value is input in the second column, based on the exchange rate selected, 3rd column should be Auto-populated."*
* **Priority:** High
* **Requirement:** Changing an INR input or changing the exchange rate must immediately update foreign currency figures across all annexure rows and totals.

### SR-COND-001: Conditional Education Loan Annexure
* **Source:** Page 5: *"This Annexure is enabled only if the user has selected 'YES' to whether education loan availed question in the 3rd Tab under client details."*
* **Priority:** High
* **Requirement:** Annexure IV must be strictly hidden and disabled unless Certificate Type is `Student Visa` AND `educationLoanAvailed` is `true`.

### SR-SUM-001: Summary Table Generation
* **Source:** Page 6: *"A summary of all the annexures to be generated in a tabular format as follows: SL No. | Sources of Funds | Amount (INR) | Amount (Foreign Currency) | Reference (annexure number). Grand Total."*
* **Priority:** High
* **Requirement:** Consolidates row totals from annexures into an executive summary table with reference tags.

### SR-REP-001: Certificate Text Generation
* **Source:** Pages 7–9.
* **Priority:** High
* **Requirement:** Must render the full statutory legal certificate body text with all dynamic variables interpolated, including foreign currency grand total written in words.

### SR-UDIN-001: Manual UDIN Input
* **Source:** Page 8: *"UDIN: Manual Entry (will check the possibility of API Integration with the website later so that we can give the option 'Click here to generate UDIN')"*
* **Priority:** High
* **Requirement:** UDIN is a manual input field; API automation is out of scope for the prototype.

---

## 5. Owner-Approved Requirements (OAR)

### R-INC-001: Annual Income Separation
* **Source Basis:** Owner Decision 2026-10-17.
* **Priority:** High
* **Requirement:** Annual Family Income (Annexure III) must be displayed and totaled separately from Net Worth / Asset totals. The system **must not** automatically sum annual income into the Net Worth Grand Total.
* **Acceptance Criteria:** Summary table and certificate display a separate "Annual Income" sub-block. The Grand Total Net Worth equals Assets only (Annexure I + II + V [+/- loan subject to R-LOAN-001]).

### R-LOAN-001: Education Loan Treatment Quarantine (UNRESOLVED)
* **Source Basis:** Owner Decision 2026-10-17.
* **Priority:** Critical
* **Requirement:** Because the CA has not confirmed whether sanctioned education loans add to capacity or deduct as a liability, the calculation engine **must not** unilaterally apply an unverified rule.
* **Acceptance Criteria:** The application flags the education loan row with a `[Pending CA Review]` badge in the summary. The system displays:
  * "Total Asset Value (Excluding Loan)"
  * "Sanctioned Education Loan: ₹X / $Y [Subject to CA Classification]"
  * Final certificate template leaves the loan inclusion pending explicit review rather than silently falsifying the total.

### R-APP-001: Dynamic Multiple Tourist Visa Applicants
* **Source Basis:** Owner Decision 2026-10-17 & PDF Page 8.
* **Priority:** High
* **Requirement:** The Tourist Visa Client Details tab must feature a dynamic list/table allowing the addition and removal of multiple applicants.
* **Data Fields per Applicant:** Full Name, Relationship to Inviter (e.g. Father, Mother, Sibling), and Passport Number.
* **Report Representation:** The generated certificate must list all applicants in the formal invitee table (Page 8) and refer to them collectively in the body text.

### R-CUR-001: Foreign-Currency Calculation & Precision
* **Source Basis:** Owner Decision 2026-10-17.
* **Priority:** High
* **Formula:** $\text{Amount}_{FC} = \frac{\text{Amount}_{INR}}{\text{Exchange Rate}}$
* **Rate Convention:** Exchange rate represents INR per 1 unit of Foreign Currency (e.g., 84.50 means 1 USD = ₹84.50).
* **Display Precision:** Displayed foreign currency figures must show exactly two decimal places.
* **Words Generation:** The amount-in-words converter must include cents/minor units (e.g. *"and Forty-Seven Cents only"*).

### R-PDF-001: Downloadable PDF Generation & Output Status Clarification
* **Source Basis:** Owner Decision 2026-10-17 (Clarified in Phase 1.4).
* **Priority:** High
* **Requirement:** The prototype must generate a downloadable, formatted vector PDF of the certificate directly from the browser. The system distinguishes three distinct states:
  1. **State 1: PDF Generation (Demonstration & Stakeholder Review):**
     * The prototype can generate and download a demonstration PDF directly from the browser using synthetic data and provisional calculations.
     * Open CA-dependent accounting questions (e.g., education loan classification or provisional rounding) **must NOT block PDF generation**. The demonstration document must remain fully generated and accessible for stakeholder review and feedback.
  2. **State 2: Pending Review (Visible Unresolved Notices):**
     * If rounding discrepancies occur ($\Delta > 0$) or unresolved accounting rules affect figures or wording (such as `R-LOAN-001` quarantined loan, `UNRES-ROUND-001` provisional rounding, or `UNRES-NOTE-001` country adaptation), both the in-browser preview and the downloadable PDF must visibly and prominently display explicit pending-CA-review notices.
  3. **State 3: Final Certificate Issuance (Strictly Prohibited):**
     * The prototype must **never claim to issue a final CA-approved certificate**, validate a UDIN, or establish legal compliance without explicit CA approval.
     * All prototype outputs (screen preview and PDF) must carry visible, prominent provisional disclaimers (`PROVISIONAL PROTOTYPE DEMONSTRATION — NOT A FINAL CA CERTIFICATE`), and label the UDIN as `UDIN (Manual Entry - Unverified)`.
* **Acceptance Criteria (Planned — not yet executed):**
  * *Synthetic Demonstration PDF:* When a fictional demo profile is active (`isDemoProfile === true`), the generated PDF is labeled with both the prototype disclaimer and the `DEMO — FICTIONAL DATA` watermark.
  * *Manual Data Demonstration PDF:* When user-entered/manual data is active (`isDemoProfile === false`), the generated PDF contains the unconditional prototype disclaimer (`PROVISIONAL PROTOTYPE DEMONSTRATION — NOT A FINAL CA CERTIFICATE`) but strictly omits the `DEMO — FICTIONAL DATA` watermark.
  * *Conditional Rounding Discrepancy Warning:* When $\Delta > 0$, the generated PDF summary table includes a prominent warning banner with the dynamic delta formatted in the destination currency code and symbol; when $\Delta == 0$, no discrepancy warning is rendered.
  * *Conditional Education Loan Quarantine:* When `educationLoanAvailed === true` (Student Visa only), the generated PDF presents the loan in an isolated section marked `[Pending CA Review]` and does not add it to confirmed assets; when `false` (or Tourist Visa), the loan section is completely omitted.
  * *No False Claims of Final Certification:* PDF document metadata, headers, footers, and signature block explicitly disclaim final statutory certification, ICAI validation, or legal visa clearance under all input conditions.

### R-UDIN-001: Flexible Manual UDIN Entry (No Rigid Validation)
* **Source Basis:** Owner Decision 2026-10-17 & PDF Page 8 (`SR-UDIN-001`).
* **Priority:** Medium
* **Requirement:** Allow manual UDIN entry without enforcing rigid synthetic regex validation until CA-approved rules are known. The system shall label the entered UDIN as an unverified manual entry.
* **Acceptance Criteria:** Any alphanumeric string (or empty draft state) is accepted without crashing or blocking form progress; certificate output displays the entered value labeled `UDIN (Manual Entry - Unverified)`.

### R-STORE-001: Browser Tab Session Storage Lifecycle
* **Source Basis:** Owner Decision 2026-10-17 (Clarified in Phase 1.2 & 1.3).
* **Priority:** High
* **Requirement:** The prototype must preserve draft certificate data across in-tab page refreshes using browser-managed `sessionStorage`.
  * **Mechanism:** Data is serialized to browser `sessionStorage` under a dedicated session key (`project_bala_draft`). It is **not** purely in-memory application state; it relies on browser-managed session storage.
  * **Step Navigation (Intended Behavior):** Active draft remains available and mutable while navigating forward and backward between wizard steps.
  * **In-Tab Page Refresh (Intended Behavior):** Draft data is restored from `sessionStorage` upon component mount within the same tab session.
  * **Tab Closure & Browser Restart (Expected Browser Behavior):** Under standard W3C Web Storage specifications, closing the tab terminates the browsing context and `sessionStorage` is discarded. However, because browser implementations vary (e.g. session-restore features, background process retention, or startup settings), complete data destruction is documented as expected platform behavior rather than an unconditional software guarantee.
  * **Duplicated Tabs (Expected Browser Behavior):** Modern browser engines typically copy the current tab's `sessionStorage` into a newly duplicated tab, after which the two contexts diverge. Subsequent edits in either tab remain isolated.
  * **Crashes & Abrupt Termination:** Behavior depends on the host browser's crash recovery settings. The software does not promise crash resilience.
  * **Storage Failure & Fallback Handling:** If `sessionStorage` is disabled (e.g. strict security policies) or throws a quota error, the application must fall back to volatile React in-memory state and present a prominent warning: *"⚠️ Warning: Browser session storage is disabled or unavailable. Your draft will only be kept while this page stays open without reload."* The UI must never falsely claim that data was saved.
  * **Confidentiality & URL Hygiene:** `sessionStorage` is **not** encrypted storage. It does not protect against physical inspection of an unlocked device or malicious browser extensions. Sensitive draft data must never be appended to URL query parameters, logged to browser console in production mode, or leaked in network headers.
  * **Prohibited Storage:** `localStorage`, IndexedDB, cookies, remote databases, or backend services are strictly prohibited for draft data in this prototype.
* **Acceptance Criteria (Planned — not yet executed):** Draft survives page refresh within the same tab; `localStorage` remains empty; fallback notification displays if storage is blocked; no sensitive data appears in URLs or console logs.

### R-DEMO-001: Fictional Demonstration Profiles
* **Source Basis:** Owner Decision 2026-10-17 (Phase 1.2).
* **Priority:** Medium
* **Requirement:** The application must provide one-click loading of synthetic demonstration profiles for CA presentations.
  * **Strict Fiction Rule:** All names, passport numbers, addresses, properties, bank accounts, and employer details must be completely fictional. No real individual or firm data shall be included.
  * **Watermark & Labeling:** When a demonstration profile is active (`isDemoProfile === true`), the UI and generated PDF outputs must be prominently labeled `DEMO — FICTIONAL DATA`. This label is strictly suppressed when a user manually enters data.
  * **Coverage:** Two distinct demo profiles must be provided:
    1. *Student Visa Demo Profile:* Student applicant, father relative, US destination, foreign currency USD, Annexures I, II, III, and V populated, Education Loan toggled to Yes with Annexure IV populated.
    2. *Tourist Visa Demo Profile:* Joint parent applicants (Father & Mother), inviter residing abroad, UK destination, foreign currency GBP, employed inviter status, Annexures I, II, III, and V populated.
  * **Consistency:** Demo data must undergo identical validation, decimal calculations, session storage serialization, and PDF generation as manually entered data.
  * **Reset Capability:** A prominent "Clear Draft / Start Fresh" button must allow resetting the entire form to a clean state.
* **Acceptance Criteria (Planned — not yet executed):** Clicking a demo button populates all relevant tabs consistently with `DEMO — FICTIONAL DATA` active; summary calculations match decimal rules; clicking reset clears session storage and resets all inputs; manual data entry operates without the demo watermark while retaining unconditional prototype disclaimers.

---

## 6. Recommendations (REC) — Proposed Technical Standards

* **REC-PREC-001 (Decimal Precision Engine):** Use arbitrary-precision decimal arithmetic (`decimal.js`) to eliminate binary floating-point rounding errors.
* **REC-PRINT-001 (Dual Output Strategy):** Provide both a high-fidelity browser print stylesheet (`@media print`) and a direct structured vector PDF download trigger (`pdfmake`) to guarantee consistent cross-browser printing.
* **REC-SEEDS-001 (Country & Property Seed Data):** Provide offline ISO country-to-currency lookups and standard property category seed lists to accelerate data entry without external API lookups.

---

## 7. Unresolved Business Rules (UNRES)

* **UNRES-LOAN-001 (Education Loan Classification):** Does sanctioned education loan count as an addition to financial capacity for student visa purposes, or must it be classified as a liability? *Status: Quarantined behind `[Pending CA Review]` banner; calculation engine isolates loan from Net Worth Grand Total.*
* **UNRES-INC-001 (Annual Income Presentation):** In the final tourist visa certificate, does annual income appear as a separate line item in the summary table, or as an attached financial data questionnaire annexure only? *Status: Presented as distinct secondary table.*
* **UNRES-ROUND-001 (Subtotal Rounding Discrepancy & Three-State Approval Model):**
  * *Context:* When converting multiple INR rows, the sum of displayed 2-decimal foreign currency rows ($\sum \text{Round}_2(\text{Row}_{FC})$) may differ from the converted aggregate ($\text{Round}_2(\sum \text{Row}_{INR} / E)$).
  * *Provisional Policy:* Approach B (converting aggregate INR and rounding) is adopted provisionally for prototype demonstration only. **Neither Approach A nor Approach B has CA approval.**
  * *Decimal Difference Calculation:* The difference is calculated using arbitrary-precision decimal arithmetic:
    $$\Delta = |S_{display} - S_{conv}|$$
    where $S_{display} = \sum_{i=1}^n \text{Round}_2(\text{Row}_{FC}(i))$ and $S_{conv} = \text{Round}_2\left(\frac{\sum_{i=1}^n \text{Row}_{INR}(i)}{E}\right)$.
  * *Dynamic Formatting:* When a discrepancy occurs ($\Delta > 0$), the difference must be dynamically formatted to two decimal places using the selected currency code and symbol (e.g. `0.01 USD`, `0.02 GBP`, `1.50 EUR`), handling zero, one-cent, multi-cent, and larger discrepancies without hard-coded amounts.
  * *Three Independent Approval States:*
    1. **Numerical Discrepancy Detected:** `hasDiscrepancy: boolean` (`true` if $\Delta > 0$, `false` if $\Delta == 0$).
    2. **Accounting Policy Approval:** `accountingApprovalStatus: 'unresolved' | 'approved'`. Remains **strictly unresolved** regardless of whether $\Delta == 0$ or $\Delta > 0$. Zero numerical discrepancy does NOT imply CA policy approval.
    3. **Certificate Final Eligibility:** `certificateFinalEligibility: 'provisional_only' | 'final_certified'`. The report is strictly **provisional only** and cannot be presented as a final certified document.
  * *Warning Banner:* If $\Delta > 0$, the system renders:
    > `⚠️ [Pending CA Review: Subtotal Rounding Discrepancy Detected — The sum of displayed rows ({{formattedSdisplay}}) differs from the converted total ({{formattedSconv}}) by {{formattedDelta}}. This provisional total requires CA accounting confirmation.]`
  * *Preview & PDF Parity:* The warning banner and provisional notice must appear identically in the UI financial summary, the certificate preview, and the exported PDF.
* **UNRES-NOTE-001 (Dynamic Country in Note 4):** On Page 7 Note 4, "United States of America" is hard-coded in the sample. Dynamic substitution of destination country is flagged as an adaptation pending CA approval.
* **UNRES-NOTE-002 (Note 1 Rounding Disclaimer):** Source Note 1 states "nearest units of denomination", while the sample certificate displays cents. Rephrasing Note 1 to "two decimal places" remains pending CA confirmation.
* **UNRES-WORD-001 (Amount-in-Words Statutory Status):** The legal status and exact grammatical rules for cents/pence representation in foreign capacity certificates remain an owner-approved working implementation pending formal CA approval.
* **UNRES-REL-001 (Tourist Visa Non-Parent Relationship):** Source template specifies "his/her parents". Legal phrasing for other applicant relationships (siblings, spouses, children) remains pending CA confirmation.

---

## 8. Non-Functional Requirements (NFR)

* **NFR-PERF-001 (Reactivity):** Annexure recalculations and summary updates must render in $< 50\text{ms}$ upon user keystroke.
* **NFR-PRIV-001 (Data Privacy):** Zero transmission of financial or client data across the network in prototype mode.
* **NFR-COMP-001 (Cross-Browser Layout):** Compatible with Chrome, Firefox, Edge, and Safari on desktop viewports ($\ge 1024\text{px}$).
* **NFR-AESTH-001 (Visual Excellence):** Clean, modern, accessible typography, high-contrast tables, clear validation cues, and formal typography for certificates.
