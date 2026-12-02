# Project Bala (VisaCert Studio) — Live CA Demonstration Guide

**Target Audience:** Practicing Indian Chartered Accountant (CA)  
**Estimated Duration:** 12–15 minutes  
**Pre-Generated Fictional Sample PDFs:**
- Student Visa Sample: `docs/samples/Sample_Student_Visa_Certificate_DEMO.pdf`
- Tourist Visa Sample: `docs/samples/Sample_Tourist_Visa_Certificate_DEMO.pdf`

---

## 1. Pre-Demo Preparation (1 Minute)

1. Start the local preview or dev server in `e:\project2\CA`:
   ```powershell
   npm run build
   npm run preview
   ```
   Open `http://localhost:4173` in Chrome or Microsoft Edge.
2. **Privacy Callout for the CA:** Point out the sidebar footer (`Local Sandbox`) and top badge (`Client-Side Only (NFR-PRIV-001)`). Explain that all inputs stay strictly in browser tab `sessionStorage` (`project_bala_draft`, `project_bala_workspace`), **zero** data is written to `localStorage`, and **zero** network requests leave the workstation.

---

## 2. Step-by-Step Live Walkthrough Script

### Part A — Welcome Screen & 1-Click Demo Profiles (2 Minutes)
1. Click **Certificates** in the left sidebar to open **Step 1: Entry (`Welcome`)**.
2. Demonstrate the Page 1 blueprint access options (`SR-AUTH-001`):
   - Click **Login** and **Sign Up** to preview how practitioner credentials and the prompt *"Sign up now to save your information for future usage"* work in this local demo without any cloud backend.
   - Click **Continue as Guest** to start a clean manual walkthrough.
   - *(Tip: Use the two **Load Demo** cards on Entry or **Student Demo** / **Tourist Demo** in Dashboard anytime to jump directly to a complete pre-filled certificate stamped `DEMO — FICTIONAL DATA`.)*

### Part B — Live Student Visa Workflow (6 Minutes)
1. **Step 2 (`Select Certificate`):** Select **Student Visa — Certificate of Financial Capacity** and click **Continue**.
2. **Step 3 (`CA Details`):**
   - Enter demo practitioner fields (`CA. Vikramaditya Rao`, switch Capacity between **Individual** and **Partner** to show mandatory **FRN** toggle, `Membership No: 214598`, `Firm Name`, `Registered Address`, `Place`, `Date`, manual `UDIN` note). Click **Continue**.
3. **Step 4 (`Currency & FX`):**
   - Select **United States** from the Country dropdown to show automatic currency suggestion (`USD`, `$`, `84.50`).
   - Toggle **Manual Currency Override** briefly to show arbitrary 3-letter ISO currency support, then switch back to `USD`.
   - Manually change `Rate (INR per 1 USD)` (for example `84.50` -> `85.00`) to demonstrate full rate editability. Click **Continue**.
4. **Step 5 (`Client Details`):**
   - Enter synthetic applicant details (`Aarav Demo Verma`, prefix `S/o`, Father's name, address, passport).
   - Toggle **Education Loan Availed = Yes** to reveal **Annexure IV** conditionally in the next step. Click **Continue**.
5. **Step 6 (`Sources of Funds — Annexures I to V`):**
   - **Annexure I (Property):** Click **Add Property Row**, fill preset type/measurement/address/owner, adjust **Ownership %** (e.g., `50%`) to demonstrate joint-holding proration, and add/delete an extra row to confirm live recalculation.
   - **Annexure II (Bank Balances):** Add an FD or Savings row; point out automatic Indian Lakhs/Crores scale helper (`describeINRScale`).
   - **Annexure III (Annual Family Income):** Add a Salary/ITR row and point out the amber boundary notice: **never added to Net Worth (`R-INC-001`)**.
   - **Annexure IV (Education Loan — Conditional):** Visible because Student Visa Loan = `Yes`. Add a loan row (`Bank Name`, `Sanction Ref`, `Branch`, `Borrower(s)`, `INR`); point out the quarantine status **`pending_ca_review`** (`R-LOAN-001` — never silently added or deducted from Net Worth).
   - **Annexure V (Family Savings):** Add two rows and toggle category between **Gold Ornaments** (grams + held-in name), **LIC Policy** (policy no + insurer), **PF Balance**, and **Shares**.
   - **Live FX Recalculation & Discrepancy Demo:** Step back to **Currency**, change FX rate (e.g., `85` -> `84.50`), advance back to Annexures, and highlight how every row converts via `decimal.js` and the **Live Calculated Net Worth (`I + II + V`)** + **Rounding Delta** banner updates dynamically.
6. **Step 7 (`Summary, Preview & PDF`):**
   - Point out the separate Net Worth Summary Table, Amount in Words, Segregated Annual Income table, Quarantined Education Loan table, and `DEMO — FICTIONAL DATA` banner.
   - Refresh the browser (`F5`) and re-open **Certificates** to show seamless `sessionStorage` draft recovery.
   - Click **Download Vector PDF** and open the downloaded A4 PDF alongside `docs/samples/Sample_Student_Visa_Certificate_DEMO.pdf`.

### Part C — Tourist Visa Flow & Review Gate (4 Minutes)
1. Return to **Dashboard** and click **Tourist Demo**.
2. Review **Preview & Export**, highlighting:
   - Multi-applicant passport table (`Mr. Subramanian Demo Krishnan`, `Mrs. Kavitha Demo Krishnan`) with relationship wording (`UNRES-REL-001`).
   - Click **Client Details** in the stepper to demonstrate **Employed vs. Student** inviter field switching and the **Purpose of Visit** dropdown (`Tourist Visa`, `Convocation Ceremony`, `Others`).
3. Download the Tourist Visa PDF (`Sample_Tourist_Visa_Certificate_DEMO.pdf` benchmark).
4. Briefly open **Review & Approval** and **Settings** in the sidebar to show the provisional CA sign-off checklist (`UNRES-*`) and offline `.enc.json` AES-256-GCM encrypted backup/purge controls.

---

## 3. Closing Prompts for the CA
- Use [CA_FEEDBACK_CHECKLIST.md](file:///E:/project2/CA/CA_FEEDBACK_CHECKLIST.md) during or immediately after the walkthrough to record decisions on the unresolved accounting rules (`UNRES-LOAN-001`, `UNRES-ROUND-001`, `UNRES-NOTE-001`, `UNRES-NOTE-002`) before scoping any further build phase.
