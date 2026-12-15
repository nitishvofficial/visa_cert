---
document_id: visacert-ai-kb-master
title: VisaCert Studio — Comprehensive AI Guide Knowledge Base
audience: Beginner and Intermediate Chartered Accountants (CAs) & Audit Staff
rag_platform: Lyzr RAG Knowledge Base (Ingestion-Ready)
source_of_truth: Verified VisaCert Studio Application Codebase & Specifications
status: Active (Pending CA Policy Decisions Preserved Explicitly)
---

# VisaCert Studio — Master AI Guide Knowledge Base

> **Compliance Notice:** VisaCert Studio is a preparation, calculation, evidence-organization, and PDF formatting tool for Chartered Accountants in India. **AI guidance, draft generation, upload of supporting files, and UDIN syntax checks do not verify evidence, resolve accounting policy questions, or approve a certificate.** Only an authorized Chartered Accountant can verify evidence, confirm unresolved policy/wording items, approve a certificate, and complete official UDIN registration on the ICAI portal.

---

## Knowledge Base Architecture & Future Lyzr RAG Index

This master document provides a complete end-to-end reference and pairs with 17 modular topic documents designed for clean chunking and retrieval inside a **Lyzr RAG Knowledge Base**.

### Recommended Lyzr Ingestion Order

Ingest documents in the following order so foundational concepts, boundaries, and unresolved rules anchor retrieval before workflow details:

| Ingestion Order | File Path | Title | Category Tag | Primary Audience |
|---|---|---|---|---|
| 1 | `docs/ai-guide/VISACERT_AI_KNOWLEDGE_BASE.md` | Master Knowledge Base Reference | `overview`, `master_index` | All Users |
| 2 | `docs/ai-guide/UNRESOLVED_BUSINESS_RULES.md` | Register of Unresolved Business Rules (`UNRES-*`) | `compliance`, `unresolved_rules` | CAs, Reviewers |
| 3 | `docs/ai-guide/knowledge/16_glossary.md` | Plain-English & ICAI Workflow Glossary | `glossary`, `terminology` | Beginners |
| 4 | `docs/ai-guide/knowledge/01_getting_started.md` | Getting Started, Login & Workspace Modes | `onboarding`, `auth` | Beginners |
| 5 | `docs/ai-guide/knowledge/02_client_and_certificate_management.md` | Client Directory & Certificate Lifecycle | `clients`, `certificates` | All Users |
| 6 | `docs/ai-guide/knowledge/03_student_and_tourist_visa.md` | Student Visa vs. Tourist Visa Workflows | `visa_types`, `templates` | All Users |
| 7 | `docs/ai-guide/knowledge/04_annexure_I_property.md` | Annexure I — Immovable Property | `annexure_1`, `assets` | Preparers, CAs |
| 8 | `docs/ai-guide/knowledge/05_annexure_II_bank_balances.md` | Annexure II — Liquid Bank Balances | `annexure_2`, `assets` | Preparers, CAs |
| 9 | `docs/ai-guide/knowledge/06_annexure_III_income.md` | Annexure III — Annual Family Income | `annexure_3`, `income` | Preparers, CAs |
| 10 | `docs/ai-guide/knowledge/07_annexure_IV_education_loans.md` | Annexure IV — Education Loans | `annexure_4`, `loans` | Preparers, CAs |
| 11 | `docs/ai-guide/knowledge/08_annexure_V_investments.md` | Annexure V — Family Savings & Investments | `annexure_5`, `assets` | Preparers, CAs |
| 12 | `docs/ai-guide/knowledge/09_financial_calculations.md` | Financial Calculations, FX & Rounding | `calculations`, `rounding` | All Users |
| 13 | `docs/ai-guide/knowledge/10_evidence_management.md` | Entry-Linked Evidence & Evidence Register | `evidence`, `uploads` | Preparers, CAs |
| 14 | `docs/ai-guide/knowledge/11_ca_verification.md` | CA Verification, Remarks, Rejection & Waivers | `ca_verification`, `evidence` | CAs |
| 15 | `docs/ai-guide/knowledge/12_review_and_approval.md` | Review & Approval Workspace and Blockers | `review`, `approval_gates` | CAs |
| 16 | `docs/ai-guide/knowledge/13_corrections_and_resubmission.md` | Corrections, Version History & Resubmission | `corrections`, `versioning` | All Users |
| 17 | `docs/ai-guide/knowledge/14_pdf_and_udin.md` | Draft vs. Final PDF Generation & UDIN | `pdf`, `udin` | All Users |
| 18 | `docs/ai-guide/knowledge/15_troubleshooting_faq.md` | Practical Troubleshooting & FAQs | `faq`, `troubleshooting` | All Users |

### Suggested Lyzr Metadata Schema

When ingesting into Lyzr RAG, attach metadata attributes per file:
- `product`: `visacert_studio`
- `topic`: e.g., `annexure_1`, `evidence_management`, `review_approval`, `financial_calculations`, `udin_pdf`
- `role_scope`: `beginner_ca | intermediate_ca | audit_staff | signing_ca`
- `contains_pending_rules`: `true | false`
- `related_docs`: comma-separated module filenames (listed in each modular document)

---

## Section 1: Introduction to VisaCert Studio

### 1.1 What VisaCert Studio Is
VisaCert Studio is a web application built specifically for Indian Chartered Accountants (CAs) and their practice teams to prepare, verify, review, and generate **Student Visa Certificates of Financial Capacity** and **Tourist / Visitor Visa Net Worth Certificates**.

Instead of assembling certificates manually across disconnected Word templates and Excel sheets, VisaCert Studio combines:
1. A guided **7-step Certificate Wizard**
2. Exact **Decimal arithmetic** (`decimal.js` in the browser and Python `Decimal` on the backend)
3. **Entry-linked supporting evidence management** backed by private encrypted Amazon S3 storage
4. A **backend-authoritative Review & Approval gate** with immutable version history and audit logging
5. Clean **A4 vector PDF generation** (`pdfmake`) clearly separated into Draft previews and UDIN-gated Final exports

### 1.2 Who Should Use It
- **Signing Chartered Accountants (Partners or Sole Proprietors):** Reviewing financial figures, verifying linked supporting documents, confirming accounting/wording gates, approving certificates, entering an 18-character UDIN, and exporting final PDFs.
- **CA Audit Staff & Article Assistants (Beginner / Intermediate Users):** Onboarding clients, entering CA/currency/applicant details, populating Annexures I–V, uploading entry-specific supporting evidence, and preparing draft certificates for CA review.
- **Note on Practitioner Profile:** Any authenticated user can prepare drafts and upload documents, **but only an account with a saved ICAI CA Practitioner Profile (`caName` + `membershipNumber`) can mark supporting evidence as `Verified`**.

### 1.3 What Problems It Solves
Manual certificate preparation in Word/Excel commonly causes:
- **Arithmetic & Rounding Drift:** Binary floating-point spreadsheet errors or undetected $0.01+ gaps between individual row totals and the converted aggregate total.
- **Misclassification of Income or Loans:** Accidentally adding recurring annual income (Annexure III) or sanctioned education loans (Annexure IV) into capital Net Worth.
- **Disconnected Evidence Tracking:** Generic folder uploads where staff cannot tell which financial row still lacks its Title Deed, Bank Statement, ITR, or Gold Valuation Report.
- **Accidental Premature Sign-Off Claims:** Presenting a draft PDF as "CA Approved" or overwriting finalized versions silently without preserving history.

### 1.4 Main Application Capabilities
- **Two Structured Templates:** Student Visa (Financial Capacity) and Tourist Visa (Net Worth), preserving `[ADAPTATION - PENDING CA APPROVAL]` flags until CA confirmation.
- **Account-Scoped PostgreSQL Workspace:** Multi-tenant isolation enforced per authenticated Supabase user via PostgreSQL Row-Level Security (`app_user`).
- **Private Encrypted S3 Storage:** Presigned direct browser uploads (`aws:kms` encryption when KMS is configured, else `AES256`) scoped strictly by user, certificate, and document ID.
- **Ephemeral Guest Mode:** Quick single-tab browser session (`sessionStorage`, zero `localStorage`) with optional IndexedDB binary storage and AES-256-GCM `.enc.json` encrypted backup export/restore.
- **Optional Client-Side `.txt` Import:** Preview-before-accept structured text parser inside Sources of Funds (`AnnexuresStep`) that marks imported rows as `User-Provided • Unverified` and never auto-creates empty or zero-value assets.
- **Full Auditability & Versioning:** Every correction request, field-level change, remarks update, verification decision, CA approval, and final export is recorded with timestamps and immutable snapshot versions.

### 1.5 Important Terminology
- **Net Worth / Confirmed Assets:** Sum of **Annexure I (Immovable Property) + Annexure II (Liquid Bank Balances) + Annexure V (Family Savings & Investments)** adjusted by ownership share percentage.
- **Segregated P&L Item (Annexure III):** Annual Family Income; shown separately for reference and **never added to Net Worth**.
- **Quarantined Facility (Annexure IV):** Sanctioned Education Loan; isolated under `[Pending CA Review]` and **never added to or deducted from Net Worth** automatically.
- **Pending Verification vs. Verified vs. Waived:** Newly uploaded files are always `Pending Verification`. Only an authorized CA with a saved `CAProfile` can mark them `Verified`. A `Waived` entry has no verified upload but has an explicit CA waiver reason; **neither `Uploaded`/`Pending Verification` nor `Waived` means `Verified`**.
- **Generated vs. Approved vs. Exported:** `Generated` means a draft PDF or preview was created — it **never** means `Approved by CA`. `Approved by CA` requires passing every server-side blocker in Review & Approval. `Exported` locks the certificate after entering a syntax-valid 18-character UDIN.

---

## Section 2: Getting Started

### 2.1 Registration and Login (`AuthScreen`)
1. **Creating an Account (`Sign Up`):**
   - Click **Sign In** or **Get Started**, then switch to **Sign Up**.
   - Enter **Full Name**, **Email Address**, and a strong **Password** (minimum 8 characters, at least 1 uppercase letter, 1 lowercase letter, 1 digit, and 1 special character), confirm the password, and accept the **Terms of Service and Privacy Policy**.
   - Accounts are managed via Supabase Auth with `HttpOnly` session cookies (`sb_access_token` and `sb_refresh_token`). Email verification is currently disabled in the signup flow so accounts become usable immediately upon creation.
2. **Signing In (`CA Practitioner Sign In`):**
   - Enter your email and password. Optionally check **Remember me** for a 14-day `HttpOnly` refresh session (default session lifetime is 12 hours).
   - **Forgot Password / Reset Password:** Supported from the Sign In screen via recovery email/token.
3. **Ephemeral Guest Mode (`Continue as Guest`):**
   - Intended only for quick single-tab preparation without cloud persistence. Drafts live only in browser `sessionStorage` (`visacert_draft`) and disappear when the browser tab closes unless exported as an encrypted `.enc.json` backup in **Settings**.
   - Cloud S3 uploads, PostgreSQL history, and server-side CA verification gates require signing in (`Authenticated` mode).

### 2.2 Setting Up Your CA Practitioner Profile (Important First Step)
Navigate to **Certificates → Step 3 (`CA & Firm Details`)** or save your practitioner profile via the workspace/API (`CAProfile`). To verify supporting documents later in the Evidence Register, your `CAProfile` must contain:
- **CA Signing Name** (`caName`, min 2 chars)
- **Signing Capacity** (`individual` or `partner`)
- **ICAI Membership Number** (`membershipNumber`, 4 to 8 numeric digits)
- **Firm Name** (`firmName`), **Firm Registration Number (`FRN`)** (mandatory if capacity is `partner`), **Registered Office Address**, and **Place of Issuance**.

### 2.3 Dashboard Explanation (`DashboardView`)
After signing in, you land on the **CA Practice Dashboard**:
- **4 KPI Cards:** `Total Certificates`, `Drafts & Complete`, `Pending CA Review`, and `Approved & Exported`. *(Note: the Dashboard `Approved & Exported` metric card counts `approved` and `generated` records in its summary bucket, while the individual row badge strictly distinguishes `Generated` from `Approved by CA` and `Exported`.)*
- **Certificates & Active Drafts List:** Search by applicant name, certificate ID, or currency code; filter by status; click **Open** to resume in the wizard, **Save Current Session Draft** to sync the active wizard draft to PostgreSQL, or **New Certificate** to start fresh.
- **Recent Clients & Recent Activity:** Quick view of saved client profiles and the append-only audit timeline.

### 2.4 Workspace Navigation Guide (`WorkspaceShell`)
The left sidebar provides 7 modules:
1. **Dashboard** — Practice overview, saved certificate list, KPIs, recent clients, and recent activity.
2. **Clients** — Client Directory to create, edit, search, and start certificates for clients.
3. **Certificates** — The **7-Step Certificate Wizard** (plus Correction Mode, Version History, and Draft/Final PDF Export).
4. **Financial Records** — Unified **Entry-Linked Supporting Evidence** view and **Central Evidence Register**.
5. **Review & Approval** — Authoritative server-evaluated approval gates, missing-evidence checklist, CA notes/waiver/wording/rounding confirmations, and CA Approval action.
6. **Templates** — Read-only preview of Statutory Student Visa and Tourist Visa templates with quick start buttons.
7. **Settings** — Inactivity timeout (5–240 minutes, default 30), Guest IndexedDB opt-in consent, AES-256-GCM encrypted backup export/restore, exchange rate history, full local audit trail, and purge controls.

### 2.5 Creating a Client (`ClientsView`)
1. Click **Clients → Add Client**.
2. Enter **Applicant / Family Name** (required), **Primary Passport Number** (automatically uppercased), **Residential Address / City**, and **Primary Certificate Type** (`Student Visa` or `Tourist Visa`).
3. Click **Save Client**. Select the client row and click **New Student Cert** or **New Tourist Cert** to launch a pre-linked certificate draft. *(Note: if you save a certificate from the wizard without manually creating a client first, the backend auto-provisions a client record in your user scope.)*

### 2.6 Creating a Certificate (7-Step Wizard Overview)
Each step is listed in the top stepper of **Certificates**:
1. **Overview & Mode** — Displays session mode (`Authenticated Cloud Sync` vs `Ephemeral Guest Tab`) and core rules.
2. **Certificate Type** — Select **Student Visa** or **Tourist / Visitor Visa**.
3. **CA & Firm Details** — Enter signing CA identity, membership number, FRN (if partner), firm address, place, report date, and optional UDIN (optional in draft).
4. **Currency & FX Rate** — Choose proposed destination country (auto-suggests currency from offline catalog) and manually enter/confirm the INR per 1 FC exchange rate. Catalog reference rates never overwrite a manually entered rate for the same currency.
5. **Client Details** — Enter student + loan flag (Student Visa) or multi-applicant passport table + foreign inviter details (Tourist Visa).
6. **Sources of Funds** — Populate Annexures I–V and upload entry-specific supporting evidence directly beneath each financial row.
7. **Summary & Certificate** — Review executive summary, reconciliation warnings, statutory notes, request corrections, inspect version history, open **Review Certificate** (jumps to Review & Approval), export a **Draft PDF**, or enter UDIN and **Finalize & Export Final PDF**.

### 2.7 Student Visa vs. Tourist Visa Workflows

| Feature | Student Visa (`Certificate of Financial Capacity`) | Tourist / Visitor Visa (`Net Worth Certificate`) |
|---|---|---|
| **Applicant Structure** | Single student applicant with sponsor relationship prefix (`S/o`, `D/o`, `W/o`) + parent/husband name (`relativeName`). | Dynamic **Multi-Applicant Table (`R-APP-001`)** — 1 or more applicants (e.g., Father & Mother), each with independent full name, relationship to inviter, and passport number. |
| **Inviter / Purpose Fields** | Destination country captured in Currency step (`proposedCountryOfVisit`); residential address in India. | Permanent address in India, **Purpose of Visit** (`Tourist Visa`, `Convocation Ceremony`, or `Others`), **Host Inviter Abroad** (name, gender for `his`/`her` & `Son`/`Daughter` wording, foreign address, status `Employed` or `Student` with employer/university details). |
| **Education Loan (Annexure IV)** | Enabled when **Sanctioned Education Loan Facility** (`educationLoanAvailed`) = **Yes** (or if loan rows exist). Always quarantined under `[Pending CA Review]`. | Not normally used; UI displays Annexure IV only if loan rows exist (`educationLoanAvailed` applies to Student Visa). |
| **Net Worth Formula** | `Annexure I + Annexure II + Annexure V` | `Annexure I + Annexure II + Annexure V` |
| **Annual Income (Annexure III)** | Segregated; never added to Net Worth. | Segregated; never added to Net Worth. |

---

## Section 3: Understanding Annexures I–V

In **Certificates → Step 6 (`Sources of Funds`)**, every financial entry has an **Effective INR** value, a **Foreign Currency (`FC`)** equivalent, and an attached **Entry Evidence Strip** showing the required document type, current evidence status badge, and an **Upload Evidence** button bound to that exact row.

> **Important Rule Across Annexures I, II, and V:** Every row has an **Ownership Share % (`Share %`)** field. Valid ownership values are **strictly `> 0` and `<= 100`** (`100%` if left blank). Entering `0%`, negative numbers, or `> 100%` is rejected by both frontend and backend validation.

---

### 3.1 Annexure I — Immovable Property of the Family
- **Purpose:** Records family-owned real estate (houses, flats, plots, agricultural land, commercial property) counted toward **Confirmed Net Worth**.
- **Fields & Meaning:**
  - `Property Type`: Preset (`Residential Flat`, `Open Plot`, `Independent House`, `Residential Villa`, `Agricultural Land`, `Commercial Property`) or `Other (Specify)`.
  - `Measurement`: Area/size string (e.g., `2400 sq.ft`).
  - `Address`: Property location.
  - `Held In Name Of`: Legal owner name(s) per title deed (if joint names contain `&` at `100%` share, system alerts you to confirm co-owner percentage).
  - `Relationship`: Owner relationship to applicant (`Self`, `Father`, `Mother`, `Spouse`, `Other`).
  - `Share %`: Applicant/family ownership percentage (`> 0` to `100`).
  - `Valuation (INR ₹)`: Gross market valuation in INR (must be `>= 0`; `₹0` triggers a zero-amount warning).
  - `Valuation (FC)`: Auto-calculated `round_2(Effective INR / FX Rate)`.
- **How to Add/Edit:** Click **+ Add Property Row**, edit fields inline, or click the red trash icon to delete.
- **Required Supporting Documents:** *Property Title Deed / Sale Deed, ownership proof, or Registered Valuer Report* (categories: `property_document`, `valuation_report`).
- **Common Mistakes:** Leaving `100%` share when the deed is jointly held with a non-sponsoring co-owner; leaving `Property Type` blank after choosing `Other`.
- **Fictional Example:** *Independent House*, `1,800 sq.ft`, `Plot 12, Madhapur, Hyderabad`, held by *Suresh Nair* (`Father`), Share `50%`, Gross Value `₹1,00,00,000` → Effective INR = `₹50,00,000` → at `1 USD = ₹84.50`, FC = `$59,171.60 USD`.

### 3.2 Annexure II — Liquid Bank Balances
- **Purpose:** Records liquid bank deposits (Savings, Fixed Deposit, Current Account) counted toward **Confirmed Net Worth**.
- **Fields & Meaning:**
  - `Account Type`: `Savings Account` (`savings_account`), `Fixed Deposit` (`fixed_deposit`), or `Current Account` (`current_account`).
  - `Bank Name`: Issuing bank name (e.g., `State Bank of India`).
  - `Account / FDR Ref`: Account or Fixed Deposit Receipt reference (e.g., `TEST-SAV-001`).
  - `Share %`: Account ownership share (`> 0` to `100`).
  - `Amount (INR ₹)` & `Amount (FC)`: Gross INR balance and ownership-adjusted FC equivalent.
- **How to Add/Edit:** Click **+ Add Bank Account**, fill fields inline.
- **Required Supporting Documents (Subtype-Aware):**
  - If `Fixed Deposit`: *FD Certificate / Bank Confirmation* (default `fd_statement`; also `balance_certificate`, `bank_statement`).
  - Otherwise (`Savings` / `Current`): *Bank Statement / Bank Balance Certificate* (default `bank_statement`; also `balance_certificate`).
- **Common Mistakes:** Selecting `Savings Account` for a Fixed Deposit (changes the recommended document label), or entering the same FD in both Annexure II and Annexure V (triggers duplicate warning/double-counting).
- **Fictional Example:** *Savings Account*, *State Bank of India*, Ref `TEST-SAV-001`, Share `100%`, Balance `₹15,00,000` → at `1 USD = ₹84.50`, FC = `$17,751.48 USD`.

### 3.3 Annexure III — Annual Income of the Family
- **Purpose:** Documents recurring annual income of parents/family (`P&L Reference`) to demonstrate ongoing financial support capacity. **Strictly excluded from Net Worth (`R-INC-001`).**
- **Fields & Meaning:**
  - `Income Category`: `Gross Total Income`, `Salary Income`, `Rental Income`, `Agricultural Income`, `Business / Profession`, or `Other Income (Specify)`.
  - `Earned By / Description`: Earner name and tax year reference (e.g., `Mother (ITR AY 2026-27)`).
  - `Annual Amount (INR ₹)` & `Annual (FC)`: Annual income figure in INR and converted FC.
- **How to Add/Edit:** Click **+ Add Income Source** and fill inline.
- **Required Supporting Documents:** *ITR, Form 16, Salary Certificate, or CA Income Statement* (`itr`, `salary_certificate`, `income_statement`).
- **Common Mistakes:** Expecting Annual Income to increase Total Confirmed Net Worth (it never does; Net Worth is strictly `I + II + V`), or forgetting to clarify presentation preference per `UNRES-INC-001`.
- **Fictional Example:** *Salary Income*, *Meera Iyer (ITR AY 2026-27)*, Annual Amount `₹18,00,000` → `$21,301.78 USD` (displayed in segregated P&L table only).

### 3.4 Annexure IV — Sanctioned Education Loan
- **Purpose:** Records sanctioned education loans for Student Visa applications when `Education Loan Availed` is set to **Yes**. **Strictly quarantined under `[Pending CA Review]` (`R-LOAN-001` / `UNRES-LOAN-001`)** and neither added to nor deducted from Net Worth automatically.
- **Fields & Meaning:** `Sanctioning Bank`, `Sanction / Account No.`, `Branch`, `Borrower(s)` (`loanHeldInNameOf`), `Sanctioned Limit (INR ₹)`, and `Limit (FC)`.
- **How to Add/Edit:** Set **Sanctioned Education Loan Facility** = `Yes` in Step 5 (`Client Details`), then click **+ Add Loan Facility** in Annexure IV. *(Note: if the client has no education loan facility, keep it `No` and do not add empty loan rows.)*
- **Required Supporting Documents:** *Education Loan Sanction Letter / Outstanding Balance Statement* (`loan_sanction_letter`, `loan_statement`).
- **Common Mistakes:** Adding a loan row even when the applicant has no sanctioned loan (`Education Loan Facility: No`), or expecting the software to add loan funds to Net Worth without CA accounting policy resolution (`UNRES-LOAN-001`).
- **Fictional Example:** *Canara Bank*, Ref `EDU-2026-991`, *MG Road Branch*, Borrower *Aarav & Suresh Kumar*, Limit `₹25,00,000` → `$29,585.80 USD` (reported solely in Quarantined Loan Schedule).

### 3.5 Annexure V — Family Savings & Investments
- **Purpose:** Records other verified family savings and investments (PF, Gold, LIC policies, Shares, Other Savings) counted toward **Confirmed Net Worth**.
- **Fields & Meaning:**
  - `Asset Category`: `Provident Fund (PF)`, `Gold Ornaments`, `LIC / Insurance Policy`, `Shares & Equities`, `Other Savings`.
  - `Particulars` (dynamic structured inputs by category):
    - *Gold:* Held in name + Quantity in grams (e.g., `250 grams`).
    - *LIC Policy:* Held in name + Policy/Account No. + Insurer Company.
    - *PF:* PF Account Number.
    - *Shares:* Company / Demat Holdings Reference.
    - *Others:* Free-text description.
  - `Share %`, `Amount (INR ₹)`, `Amount (FC)`.
- **How to Add/Edit:** Click **+ Add Investment Row**, choose `Asset Category`, fill structured particulars, share %, and INR amount.
- **Required Supporting Documents (Subtype-Aware):**
  - `LIC / Insurance Policy`: *LIC Policy Document and Current Value Statement* (`fd_statement`, `investment_statement`).
  - `Gold Ornaments`: *Gold Valuation Document or Supporting Ownership Evidence* (`valuation_report`, `investment_statement`).
  - `PF / Shares / Others`: *Investment / FD / PF Statement or Ownership Record* (`investment_statement`, `fd_statement`).
- **Common Mistakes:** Entering duplicate Fixed Deposits that already exist in Annexure II, or leaving Gold valuation unsupported by a valuation/ownership document.
- **Fictional Example:** *Gold Ornaments*, Held in *Lakshmi Rao*, `500 grams`, Share `100%`, Valuation `₹35,00,000` → `$41,420.12 USD`.

---

## Section 4: Financial Calculations

### 4.1 Core Precision Standard
Standard JavaScript `number` arithmetic (`0.1 + 0.2 !== 0.3`) is never used for financial totals. VisaCert Studio uses **`decimal.js`** (`precision = 30`, `ROUND_HALF_UP`) on the frontend and Python **`decimal.Decimal`** (`ROUND_HALF_UP` to `0.01`) on the backend. Both produce identical results.

### 4.2 Gross Value, Ownership Percentage & Effective Value
For any asset row in Annexures I, II, and V:
1. Validate `amountINR >= 0` (finite).
2. Validate `0 < ownershipPercentage <= 100` (defaults to `100` if omitted).
3. Calculate **Effective INR**:
   $$\text{Effective INR} = \text{Round}_2\left(\frac{\text{Gross Amount INR} \times \text{Ownership \%}}{100}\right)$$

### 4.3 Net Worth Formula
$$\text{Confirmed Net Worth (INR)} = \sum \text{Effective INR}_{\text{Annexure I}} + \sum \text{Effective INR}_{\text{Annexure II}} + \sum \text{Effective INR}_{\text{Annexure V}}$$
- Must be strictly `> 0` before continuing past Annexures or obtaining CA approval (`ZERO_NET_WORTH`).

### 4.4 Annexure III Income & Annexure IV Loan Treatment
- **Annexure III (`R-INC-001`):** Computed separately (`annualIncomeINR` / `annualIncomeFC`). **Never added to Net Worth.** Display format on final certificates remains subject to `UNRES-INC-001`.
- **Annexure IV (`R-LOAN-001` / `UNRES-LOAN-001`):** Summed separately into `loanTotalINR` / `loanTotalFC` when `educationLoanAvailed` is true. Classified strictly as `pending_ca_review` and **never added to or subtracted from Net Worth**.

### 4.5 Currency Conversion & Rounding Policy (`UNRES-ROUND-001`)
Each row is converted as:
$$\text{Row FC} = \text{Round}_2\left(\frac{\text{Effective INR}}{\text{Exchange Rate INR}}\right)$$
However, when multiple rows are summed, two rounding methods can differ by `$0.01` or more:
- **Approach A ($S_{display}$):** Sum of the individually rounded 2-decimal FC rows.
- **Approach B ($S_{conv}$):** Sum of all unrounded Effective INR values divided by the exchange rate, then rounded half-up to 2 decimals:
  $$S_{conv} = \text{Round}_2\left(\frac{\sum \text{Effective INR}}{\text{Exchange Rate INR}}\right)$$

**Fictional Worked Example (`1 USD = ₹84.50`):**
- Annexure I Property: `₹60,00,000 / 84.50 = $71,005.917... → $71,005.92`
- Annexure II Bank Balance: `₹15,00,000 / 84.50 = $17,751.479... → $17,751.48`
- Annexure V Gold Savings: `₹35,00,000 / 84.50 = $41,420.118... → $41,420.12`
- **Sum of displayed rows ($S_{display}$):** `71,005.92 + 17,751.48 + 41,420.12 = $130,177.52`
- **Converted aggregate total ($S_{conv}$, Approach B):** `₹1,10,00,000 / 84.50 = 130,177.514... → $130,177.51`
- **Rounding Delta ($\Delta$):** `|$130,177.52 - $130,177.51| = $0.01 USD`.

**How VisaCert Studio Handles This:**
- Provisionally uses **Approach B** for the aggregate total and labels it **PROVISIONAL ASSETS (NET WORTH — APPROACH B)** until CA confirmation.
- Never hides the `$0.01` delta or silently adjusts any row valuation.
- Triggers a visible warning banner and requires explicit CA confirmation of Approach B in **Review & Approval** (`UNRES-ROUND-001`). Even if $\Delta = 0.00$, the provisional software state remains `'unresolved'` / `'provisional_only'` until a CA explicitly reviews and approves.

### 4.6 Amount in Words & Financial Reconciliation Checks
- **Amount in Words (`amountToWords`):** Supports `USD`, `GBP`, `EUR`, `CAD`, `AUD`, `NZD`, `SGD` (International numbering) and `INR` (Lakhs/Crores); includes minor units (`Cents`, `Pence`/`Penny`, `Paise`/`Paisa`). Other 3-letter ISO currencies use `<CODE> <amount> only`.
- **Reconciliation Engine (`computeCentralFinancialReport`) flags:**
  - `OWNERSHIP_OUT_OF_RANGE` (blocking if `<= 0` or `> 100`)
  - `JOINT_OWNERSHIP_100PCT` (warning if owner contains `&` at `100%`)
  - `ZERO_AMOUNT_ROW` (warning if row INR is `0`)
  - `POSSIBLE_DUPLICATE_ENTRY` (warning for matching annexure + label + INR amount)
  - `MISSING_EVIDENCE` / `REJECTED_EVIDENCE` (per exact `rowId`)
  - `FX_SOURCE_MISSING`, `FX_DATE_INVALID`, and `FX_DATE_AFTER_REPORT_DATE` (when FX effective date > report date; neither date is auto-changed, and CA confirmation is required before approval).

---

## Section 5: Evidence Management

### 5.1 One Canonical Record, Entry-Specific Requirements
Every financial row in Annexures I–V displays its tailored requirement beneath the row AND inside **Financial Records → Financial Entries & Supporting Evidence**. Both screens read and update the exact same canonical evidence records (`workspace.evidence` synced from PostgreSQL + S3 when signed in). Navigating between screens never creates duplicates.

### 5.2 Uploading & Entry-to-Document Linking
1. Click **Upload Evidence** directly beneath any financial row (in **Sources of Funds** or **Financial Records**).
2. The upload modal automatically binds and displays (read-only):
   - `Certificate ID`
   - `Client ID`
   - `Annexure Section`
   - `Linked Financial Entry` (`rowLabel` + `rowId`)
   - Preselected `Document Category` matched to that entry's subtype.
3. Choose a valid file:
   - **Allowed formats:** `.pdf`, `.png`, `.jpg`, `.jpeg`, `.webp`, `.csv`, `.txt`
   - **Size limit:** `> 0 bytes` and `<= 10 MB` (`MAX_DOCUMENT_BYTES`)
4. Click **Upload & Link Evidence**:
   - In **Authenticated mode**, the backend (`POST /api/documents/presign-upload`) checks certificate & client ownership, verifies `(annexureKey, annexureRowId)` exists on that certificate (`400` if mismatched), checks duplicates (`409` if duplicate), returns an encrypted S3 presigned URL (`aws:kms` or `AES256`), uploads directly from browser to S3 (`PUT`), and calls `POST /api/documents/{id}/confirm` (which checks S3 `head_object` before finalizing DB persistence).
   - **Strict Isolation:** Evidence linked to `prop-1` **never** satisfies `prop-2` or any other row/annexure.

### 5.3 Duplicate Upload Detection
Uploading a file with the same filename and exact byte size to the same financial entry on the same certificate is blocked both client-side and server-side (`409 Conflict`). The modal shows **Duplicate Document Already Linked to This Entry** with two choices: **View Existing Document** or **Cancel**.

### 5.4 Evidence Register & Six Distinct Statuses
The **Central Evidence Register** (bottom of **Financial Records**) lists all canonical documents attached to the active certificate and lets authorized CAs view, download, save remarks, record verification decisions, or delete records.

| Status Label | Internal Code | Meaning | Satisfies Missing-Doc Gate? | Treated as Verified? |
|---|---|---|---|---|
| **Evidence Missing** | `evidence_missing` | No confirmed or waived evidence exists for this row. | **No** (Blocker) | **No** |
| **Uploaded** | `uploaded` | Transient upload state before CA review. | Upload present; awaits CA review | **No** |
| **Pending Verification** | `pending_verification` | Default state for every uploaded/confirmed file until CA review. | Satisfies upload presence (emits warning `UPLOADED_DOCS_PENDING_VERIFICATION`) | **No** |
| **Verified** | `verified` | Explicitly verified by an authorized CA with saved `CAProfile`. | **Yes** | **Yes** |
| **Rejected** | `rejected` | Explicitly rejected by CA (e.g., illegible, wrong name, outdated). | **No** (Still counts as missing/blocking!) | **No** |
| **Waived** | `waived` | Missing doc explicitly waived by CA with written reason (`>= 5` chars). | Cleared via explicit auditable waiver | **No — Never treated as Verified!** |

### 5.5 Saving Remarks & CA Verification Decisions Safely
- Typing in the **CA Verification Remarks** field keeps a **local draft** and shows an **`Unsaved Changes`** badge — **zero `PATCH` requests are fired per keystroke**.
- Clicking **Save Remarks** sends only your remarks while preserving the document's existing `verificationStatus` (logged as `UPDATE_EVIDENCE_REMARKS`).
- Selecting a new decision (`Pending Verification`, `Verified (CA Confirmed)`, `Rejected`, `Evidence Missing`) and clicking **Save Verification Decision** persists the status change (logged as `VERIFY_EVIDENCE`), displaying **`Saved`** or **`Save Failed`** inline.
- **CA Authorization Guard:** Setting status to `Verified` requires a saved `CAProfile` with non-empty `caName` and `membershipNumber`. Accounts without a valid `CAProfile` receive **HTTP `403 Forbidden`**.

---

## Section 6: Review & Approval

### 6.1 Accessing Review & Approval
Open **Review & Approval** from the left sidebar (or click **Review Certificate** in Wizard Step 7). Every rule here is evaluated authoritatively by the backend (`GET /api/certificates/{cert_id}/approval-eligibility`) when signed in. **Remember: AI guidance never grants CA approval.**

### 6.2 Approval Gates & Blockers
A certificate cannot be marked **Approved by CA** while any of these mandatory blockers remain:

| Blocker Code | Trigger Condition | How to Resolve |
|---|---|---|
| `ZERO_NET_WORTH` | Confirmed Net Worth (`I + II + V`) is `<= ₹0`. | Add valid asset valuation(s). |
| `OPEN_CORRECTION_ISSUES` | 1 or more correction issues remain `open` or `in_progress`. | Resolve issues in Correction Mode. |
| `REVIEWER_NAME_REQUIRED` | Reviewing CA Name (`reviewedBy`) is blank. | Enter CA Name and click **Save Review Notes** / **Approve Certificate**. |
| `CHECKLIST_UNCONFIRMED` | Review checklist checkbox is not checked/persisted. | Check box confirming review of annexures, FX, and disclosures. |
| `MISSING_SUPPORTING_DOCUMENTS` | 1 or more annexure rows have `evidence_missing` or `rejected` docs without an authorized waiver. | Upload valid supporting docs for every row, replace rejected docs, or record an explicit CA waiver reason (`>= 5` chars). |
| `UNRES-NOTE-001` | Statutory wording state (`UNRES-NOTE-001` / `UNRES-NOTE-002`) is `not_reviewed` or `changes_pending`. | Review statutory notes and explicitly select **Confirmed by CA** (if authorized/approved). |
| `UNRES-ROUND-001` | Rounding delta $\Delta > 0$ and Approach B confirmation box is unchecked. | Explicitly confirm **Approach B** rounding policy for the disclosed delta. |
| `FX_DATE_AFTER_REPORT_DATE` | FX Effective Date > Certificate Report Date and FX-date confirmation is unchecked. | Verify both dates (neither is altered automatically) and confirm explicitly if valid. |
| `ALREADY_APPROVED` / `ALREADY_EXPORTED` | Certificate is already `approved` or `exported`. | Use **Request Correction** to open a new editable draft version. |

### 6.3 How Missing Evidence, Rejections, Waivers & Checklist Work
- **Pending Documents (`pending_verification`):** Clear `MISSING_SUPPORTING_DOCUMENTS`, while displaying a visible non-blocking warning (`UPLOADED_DOCS_PENDING_VERIFICATION`) that uploaded files are not yet verified.
- **Rejected Documents:** Count directly toward `missing_document_count` and trigger `MISSING_SUPPORTING_DOCUMENTS` until replaced with valid evidence (or explicitly waived).
- **Authorized Waivers:** Checking *"Authorize explicit CA waiver for N missing supporting document(s)"* requires entering an explicit written reason (minimum 5 characters). Waived entries display **`Waived`** (never `Verified`) and are recorded in `optionalDocumentsNotice` on export.
- **Checklist Confirmation (`checklistConfirmed`):** Confirms annexure math, FX basis, and disclosures — **it never waives missing documents and never overrides unresolved statutory wording or rounding gates**.

### 6.4 Corrections and Resubmission Workflow
1. From **Summary & Certificate** or **Review & Approval**, click **Request Correction** (or **Edit Certificate** to open **Correction Mode**).
2. Even an `Exported` or `Approved` certificate can be unlocked into `Correction Required` (`correction_required`), setting `isFinalized = false` and `exportMode = "draft"`.
3. Log structured **Correction Issues** (selecting section, severity, description) and click **Edit Section** to jump directly to `Applicant Details`, `Annexure I–V`, `Currency & FX Rate`, or `Certificate Notes` without restarting the wizard.
4. Saving changes via **Save Correction Version** recomputes all Decimal figures, records exact old-vs-new field diffs, creates an immutable snapshot (`v2`, `v3`, ...), preserves historical snapshots (`v1` remains accessible and downloadable), and **automatically invalidates prior CA approval** if any material section changed.

---

## Section 7: PDF and UDIN

### 7.1 Draft PDF vs. Final PDF Export
- **Draft Preview / Export (`Export Draft PDF`):** Allowed at any valid stage without UDIN. Renders `DRAFT — NOT FOR FINAL SUBMISSION` watermark (or `DEMO — FICTIONAL DATA` for demo profiles), provisional Net Worth headings if unapproved or unconfirmed, and `[ADAPTATION - PENDING CA APPROVAL]` notes. **Generating a Draft PDF sets status to `Generated` — never `Approved by CA`.**
- **Regenerate PDF:** Re-validates data and regenerates an updated Draft PDF (or Final PDF only if already CA-approved and all final export gates pass).
- **Final Export (`Finalize & Export Final PDF`):** Calls backend `POST /api/certificates/{cert_id}/export-eligibility` and `POST /api/certificates/{cert_id}/finalize`. Disabled until:
  1. Certificate is explicitly **Approved by CA** (`approved`)
  2. Zero mandatory blockers remain (`CHECKLIST_UNCONFIRMED`, `MISSING_SUPPORTING_DOCUMENTS`, `UNRES-NOTE-001`, `UNRES-ROUND-001`, `FX_DATE_AFTER_REPORT_DATE`, `OPEN_CORRECTION_ISSUES`)
  3. A valid 18-character **ICAI UDIN** is provided.
- Once finalized, status transitions cleanly to **Exported** (`exported`) and the certificate becomes immutable unless unlocked via **Request Correction**.

### 7.2 PDF Financial Consistency & Layout Safeguards
- **Row & Subtotal Consistency:** PDF annexures display ownership-adjusted Effective INR matching the calculation engine; summary headings distinguish **TOTAL PROVISIONAL ASSETS (NET WORTH — APPROACH B)** from **TOTAL CONFIRMED ASSETS (NET WORTH)**.
- **Pagination:** Summary, Amount in Words, Segregated Annual Income (unbreakable), Conditional Quarantined Loan (unbreakable), Notes, Signature/Seal block, and Annexures I–V use controlled page breaks (`pageBreakBefore` on `annexuresHeading` only when `top > 320`) to avoid blank pages or orphaned headings.

### 7.3 UDIN Handling Rules
- **Syntax Format (`validateIcaiUdin`):** 18 characters matching `^[0-9]{8}[A-Z0-9]{10}$` (2-digit year + 6-digit CA membership number + 10 uppercase alphanumeric characters).
- **Critical Compliance Disclosure:** VisaCert Studio validates **18-character UDIN syntax only** (`udinVerificationMode: "syntax_only"`). **It does NOT connect to or verify authenticity with the official ICAI UDIN Portal API.** Both the UI and PDF footer explicitly label UDIN entries as syntax-validated / unverified by ICAI API.

---

## Section 8: Troubleshooting and FAQs

**Q1: Why can't I upload a document?**
- Check file format: only `PDF`, `PNG`, `JPG`, `JPEG`, `WEBP`, `CSV`, and `TXT` are accepted.
- Check file size: must be between `1 byte` and `10 MB`.
- If a file with the exact same filename and byte size is already attached to that financial row, duplicate protection blocks re-upload.
- If the certificate is `Exported`, click **Request Correction** first to unlock a new draft version.
- In Guest mode, binary blobs only store locally if IndexedDB consent is enabled in **Settings** or on the **Financial Records** banner.

**Q2: Why is my evidence still `Pending Verification`?**
- All uploaded documents default to `Pending Verification` upon S3 upload/confirmation. Uploading never auto-verifies a document.
- Even typing and clicking **Save Remarks** keeps `Pending Verification` intact unless a CA with a valid `CAProfile` explicitly changes the decision to `Verified (CA Confirmed)` and clicks **Save Verification Decision**.

**Q3: Why is a document marked `Rejected`?**
- A CA reviewed the file in the **Evidence Register** and selected **Rejected** + clicked **Save Verification Decision** (for example, blurred scan, wrong account holder, or expired valuation).
- A `Rejected` document **does not satisfy** the evidence requirement — it continues counting toward `MISSING_SUPPORTING_DOCUMENTS` until a corrected file is uploaded and confirmed (or explicitly waived).

**Q4: Why does an Annexure show `Evidence Missing` even though I uploaded a file elsewhere?**
- VisaCert Studio enforces **strict entry-to-document linking** by `(annexureKey, annexureRowId)`. A Property Deed uploaded to Property Row 1 will never cover Property Row 2 or Bank Account Row 1. Click **Upload Evidence** directly under the row marked `Evidence Missing`.

**Q5: What does `Waived` mean, and is it the same as `Verified`?**
- `Waived` means an authorized CA enabled the missing-document waiver in **Review & Approval** and recorded an explicit written reason (minimum 5 characters).
- **No — `Waived` never means `Verified`.** It clears the missing-document blocker transparently and logs the waiver reason in the audit trail and export notice.

**Q6: Why is my certificate not eligible for approval?**
- Open **Review & Approval** and inspect the **Authoritative Approval Gates** panel. Typical blockers include missing or rejected supporting documents (`MISSING_SUPPORTING_DOCUMENTS`), blank reviewer name (`REVIEWER_NAME_REQUIRED`), unsaved checklist (`CHECKLIST_UNCONFIRMED`), unconfirmed statutory wording (`UNRES-NOTE-001`), unconfirmed rounding delta (`UNRES-ROUND-001`), future FX date (`FX_DATE_AFTER_REPORT_DATE`), or unresolved correction issues (`OPEN_CORRECTION_ISSUES`).

**Q7: How do I correct an entry on a Generated, Approved, or Exported certificate?**
- Open **Summary & Certificate** (Step 7) or **Review & Approval**, click **Request Correction** (or **Edit Certificate**), add an issue if needed, click **Edit Section** to jump directly to the field, edit the value, and click **Save Correction Version** in Correction Mode. This creates a new version (`v2`, `v3`, ...) while preserving `v1` untouched.

**Q8: How do I save CA remarks without changing verification status (or vice versa)?**
- Go to **Financial Records → Central Evidence Register**, type your note in **CA Verification Remarks** (`Unsaved Changes` appears), and click **Save Remarks**.
- To change verification status, choose the status in **CA Verification Decision** and click **Save Verification Decision** separately.

---

## Section 9: Common Mistakes

1. **Expecting `Generated` or `Export Draft PDF` to equal `Approved by CA`:** Draft generation only sets `Generated`. Official approval happens exclusively in **Review & Approval**.
2. **Expecting Annual Income (Annexure III) or Education Loans (Annexure IV) to raise Net Worth:** Net Worth is strictly `I + II + V`.
3. **Leaving `100%` ownership on jointly held property or FD:** Adjust `Share %` (`> 0` and `<= 100`) to reflect the applicant/family's true ownership share.
4. **Uploading all PDFs under one row instead of per-row:** Each entry requires its own linked document (or explicit CA waiver).
5. **Typing CA remarks and navigating away without clicking `Save Remarks`:** Remarks use local draft state (`Unsaved Changes`) and do not auto-save on keystrokes.
6. **Trying to verify evidence without a saved CA Profile:** Accounts lacking `caName` and `membershipNumber` receive `403 Forbidden`.
7. **Assuming an 18-character UDIN is verified with ICAI:** The app checks 18-character syntax only (`syntax_only`); verify authenticity directly on the official ICAI UDIN Portal.
8. **Closing a Guest Mode browser tab without an encrypted backup:** Guest Mode is volatile (`sessionStorage` only); sign in or export a `.enc.json` backup in **Settings** before closing the tab.

---

## Section 10: Glossary (Plain English)

- **Annexure I–V:** Five standardized financial schedules dividing Immovable Property (`I`), Liquid Bank Balances (`II`), Annual Family Income (`III`), Sanctioned Education Loans (`IV`), and Family Savings/Investments (`V`).
- **Approach A vs. Approach B:** Two foreign-currency rounding methods: summing pre-rounded FC rows (`A`) vs. dividing total INR by the FX rate and rounding once (`B`, used provisionally).
- **Authoritative Approval Gates:** Server-side checks in `approval_service.py` deciding whether a certificate can be approved or exported.
- **Canonical Evidence Record:** Single source-of-truth document record shared across Annexures I–V, Financial Records, Evidence Register, and Review & Approval.
- **CAProfile:** Practitioner profile storing CA signing name, capacity (`individual`/`partner`), ICAI membership number, and optional FRN; required to mark documents `Verified`.
- **Entry-to-Document Linking:** Strict binding between one evidence file and one exact financial row via `(certificateId, annexureKey, annexureRowId)`.
- **Effective INR:** Asset INR amount multiplied by `ownershipPercentage / 100`, rounded half-up to 2 decimals.
- **UDIN (Unique Document Identification Number):** 18-character ICAI attestation identifier mandatory before Final PDF Export (checked for syntax only by VisaCert Studio).
- **`UNRES-*` Rules:** Eight documented accounting/legal policy questions marked `PENDING CA APPROVAL`.
