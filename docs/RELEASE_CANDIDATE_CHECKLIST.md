# Project Bala (VisaCert Studio) — Release Candidate Validation Checklist

**Release Candidate Date:** 2026-11-28  
**Repository:** `e:\project2\CA` (`project-bala@1.0.0`)  
**Scope:** End-to-end release candidate verification across anonymized realistic datasets, independent financial checks, failure modes, encryption/deletion hygiene, browser compatibility, benchmark investigation, and unresolved CA policy gates (zero new product features added).

---

## 1. Release Verdict

**Verdict: SUITABLE FOR A CONTROLLED PILOT ONLY (NOT ready for wider commercial deployment).**

- **Why Controlled Pilot is Supported:** All 88 automated tests pass (`tsc --noEmit`: 0 errors; `vite build`: 96.65 kB main entry / 29.01 kB gzip), end-to-end browser flows pass cleanly on Google Chrome and Microsoft Edge (`0` console errors, `0` page errors, `0` external network calls, `localStorageLength === 0`), client-side AES-GCM-256 encrypted backup/recovery and invalid/corrupted backup rejection work cleanly, deleting clients/drafts leaves zero recoverable PII in `sessionStorage` or audit logs, and both Student Visa and Tourist Visa A4 PDFs match independent financial calculations to the exact paisa and cent.
- **Why Wider Deployment is Blocked:**
  1. **Four Unresolved CA Accounting Policies** remain formally pending practicing Chartered Accountant sign-off (`UNRES-LOAN-001`, `UNRES-ROUND-001`, `UNRES-NOTE-001`, `UNRES-NOTE-002`).
  2. **Mozilla Firefox Compatibility** remains untested on this host because Firefox is not installed.

---

## 2. Anonymized Realistic Test Datasets

### Dataset A — `RC-STU-001` (Student Visa, United States — USD @ ₹84.50)
- **Applicant:** Mr. Rohan Deshmukh (Anonymized), S/o Shri Vivek Deshmukh, Passport `RC0018842`, Kothrud, Pune.
- **CA & Firm:** CA. Meenakshi Iyer (`M.No. 145902`, Partner), Iyer & Co., Chartered Accountants (`FRN 012945S`), UDIN `26145902RCABCD1001`.
- **Annexures Entered (with Partial Ownership & Multiple Rows):**
  - **Annexure I (Immovable Property):**
    - Row 1: Residential Flat (`100%`) = ₹6,500,000.00
    - Row 2: Agricultural Land (`50%` joint ownership of ₹3,200,001.00) = **₹1,600,000.50**
  - **Annexure II (Bank Balances):**
    - Row 1: SBI Savings (`100%`) = ₹850,000.00
    - Row 2: HDFC Fixed Deposit (`75%` joint ownership of ₹1,200,000.00) = **₹900,000.00**
    - Row 3: ICICI Savings (`100%`) = ₹425,000.00
  - **Annexure III (Annual Income — Excluded from Net Worth):** Salary ₹1,850,000.00 + Rental ₹360,000.00 = **₹2,210,000.00**
  - **Annexure IV (Education Loan — Quarantined per `R-LOAN-001`):** HDFC Credila (`EDU-99012`, Deccan Gymkhana Pune) = **₹3,500,000.00** (`educationLoanAvailed = true`)
  - **Annexure V (Family Savings):**
    - Row 1: EPF (`100%`) = ₹1,100,000.00
    - Row 2: Gold (`150 grams`, Sunita Deshmukh, `100%`) = ₹1,050,000.00
    - Row 3: Joint Demat MF (`50%` ownership of ₹950,000.00) = **₹475,000.00**

### Dataset B — `RC-TRV-001` (Tourist Visa, United Kingdom — GBP @ ₹108.20)
- **Applicants (3 Invitees — Multi-Applicant + Non-Parent Relationship):**
  - Shri Anand Kulkarni (`Father`, `RC0021101`), Smt. Kavita Kulkarni (`Mother`, `RC0021102`), Ms. Priya Kulkarni (`Sister`, `RC0021103`).
- **Inviter:** Dr. Vikram Kulkarni (`male`, Student pursuing PhD Robotics at Imperial College London, Purpose: `convocation_ceremony`).
- **Annexures Entered (with Partial Ownership & Multiple Rows):**
  - **Annexure I:** Independent Bungalow (`100%`: ₹9,000,000.00) + Commercial Shop (`25%` of ₹4,000,000.00 = ₹1,000,000.00) = **₹10,000,000.00**
  - **Annexure II:** Bank of Maharashtra (`100%`: ₹1,500,000.00) + Axis FD (`50%` of ₹750,000.00 = ₹375,000.00) = **₹1,875,000.00**
  - **Annexure III (Annual Income — Excluded):** Business/Consulting ₹1,600,000.00
  - **Annexure V:** LIC Policy (`99120441`, LIC of India, `100%`): **₹625,000.00**

---

## 3. Expected vs. Actual Financial Calculations

| Scenario / Check | Expected (Independent Hand Calculation) | Actual Engine / Output | Match |
| --- | --- | --- | :---: |
| **`RC-STU-001` Annexure I Effective INR** | `6,500,000 + (3,200,001 × 0.50)` = `8,100,000.50` | `8100000.5` | **PASS** |
| **`RC-STU-001` Annexure II Effective INR** | `850,000 + (1,200,000 × 0.75) + 425,000` = `2,175,000.00` | `2175000` | **PASS** |
| **`RC-STU-001` Annexure V Effective INR** | `1,100,000 + 1,050,000 + (950,000 × 0.50)` = `2,625,000.00` | `2625000` | **PASS** |
| **`RC-STU-001` Confirmed Net Worth (INR)** | `8,100,000.50 + 2,175,000 + 2,625,000` = `12,900,000.50` (Ann. III & IV excluded) | `12900000.5` | **PASS** |
| **`RC-STU-001` Confirmed Net Worth (USD @ 84.50)** | `12,900,000.50 / 84.50 = 152,662.72781...` -> **$152,662.73** | `152662.73` | **PASS** |
| **`RC-STU-001` Amount in Words** | `"United States Dollars One Hundred Fifty-Two Thousand Six Hundred Sixty-Two and Seventy-Three Cents only"` | Exact match | **PASS** |
| **`RC-STU-001` Rounding Discrepancy (USD)** | Sum of 8 rounded rows (`76923.08 + 18934.92 + 10059.17 + 10650.89 + 5029.59 + 13017.75 + 12426.04 + 5621.30`) = `$152,662.74`; Δ = **`$0.01 USD`** | `hasDiscrepancy: true`, `displayedRowsSumFC: 152662.74`, `convertedAggregateFC: 152662.73`, `discrepancyDeltaFC: 0.01`, `accountingApprovalStatus: 'unresolved'` | **PASS** |
| **`RC-STU-001` Loan Quarantine** | ₹3,500,000.00 / 84.50 = `$41,420.12`, status `pending_ca_review`, never added/deducted | `loanTotalINR: 3500000`, `loanTotalFC: 41420.12`, `loanStatus: 'pending_ca_review'` | **PASS** |
| **`RC-STU-001` FX Switch (`USD 84.50` → `GBP 108.20`)** | `12,900,000.50 / 108.20 = 119,223.66451...` -> **£119,223.66** (`Δ = £0.01`) | `totalAssetsFC: 119223.66`, `discrepancyDeltaFC: 0.01` | **PASS** |
| **`RC-TRV-001` Confirmed Net Worth (INR)** | `10,000,000 + 1,875,000 + 625,000` = `12,500,000.00` (Ann. III `₹1,600,000` excluded) | `12500000`, `annualIncomeINR: 1600000` | **PASS** |
| **`RC-TRV-001` Confirmed Net Worth (GBP @ 108.20)** | `12,500,000 / 108.20 = 115,526.802218...` -> **£115,526.80** | `115526.8` (`"British Pounds One Hundred Fifteen Thousand Five Hundred Twenty-Six and Eighty Pence only"`) | **PASS** |
| **`RC-TRV-001` Three-State Independence (`Δ = 0.00`)** | `hasDiscrepancy = false`, `Δ = 0`, MUST still remain `unresolved` / `provisional_only` | `hasDiscrepancy: false`, `discrepancyDeltaFC: 0`, `accountingApprovalStatus: 'unresolved'`, `certificateFinalEligibility: 'provisional_only'` | **PASS** |

---

## 4. Backup, Recovery, Storage Failure & Deletion Hygiene Results

| Verification Case | Chrome | Edge | Notes & Exact Observed Result |
| --- | :---: | :---: | --- |
| **AES-GCM-256 Encrypted Backup Export** | PASS | PASS | Exported `.enc.json` (`PBKDF2-SHA256`, 150,000 iterations, `AES-GCM-256`) |
| **Incorrect Password Rejection** | PASS | PASS | Displayed `role="alert"`: `"Decryption failed. Incorrect passphrase or corrupted backup file."`; workspace untouched |
| **Corrupted Ciphertext Rejection** | PASS | PASS | Mutated ciphertext tail rejected cleanly with same alert error without app crash |
| **Malformed / Non-Backup JSON Rejection** | PASS | PASS | Displayed `role="alert"`: `"Invalid encrypted backup file format."` |
| **Purge All + Full Encrypted Restore** | PASS | PASS | Purged `sessionStorage` + IndexedDB; re-imported valid `.enc.json` -> restored session completely |
| **Browser Reload Recovery (`sessionStorage`)** | PASS | PASS | Draft (`project_bala_draft`) and workspace (`project_bala_workspace`) recovered cleanly across `page.reload()` (`recoveredDraftVisible: true`) |
| **Zero `localStorage` Writes** | PASS | PASS | `window.localStorage.length === 0` after full workflows in both browsers |
| **Simulated `sessionStorage` Failure (`SecurityError`)** | PASS | PASS | App fell back to in-memory volatile state and rendered `"Browser session storage is disabled or unavailable"` banner (`failPageErrors: []`) |
| **Client & Snapshot Deletion Leak Fix** | PASS | PASS | **RC Defect Fixed:** `deleteClient` and `deleteCertificate` in `src/state/workspace-context.tsx` now cascade-delete associated IndexedDB evidence blobs, reset the active wizard draft if it matches the deleted client/certificate, and redact deleted client/snapshot names from `auditTrail`. Verified post-delete `draftStr` and `workspaceStr` contain **no** deleted client PII (`false` in both browsers). |
| **Draft Reset Leak Check** | PASS | PASS | Clearing draft removes entered CA/client details from `sessionStorage['project_bala_draft']` cleanly (`postResetContainsLeakCheck: false`) |

---

## 5. Browser Compatibility & PDF Verification Results

### Browser Matrix
- **Google Chrome (`chrome.exe`, Playwright headless):** **PASS** (`0` console errors, `0` page errors, `0` external network requests).
- **Microsoft Edge (`msedge.exe`, Playwright headless):** **PASS** (`0` console errors, `0` page errors, `0` external network requests).
- **Mozilla Firefox:** **UNTESTED / LIMITATION** — Firefox binary is not installed on the verification host (`C:\Program Files\Mozilla Firefox\firefox.exe` and `(x86)` absent, no Playwright Firefox runtime). Manual QA on Firefox is required before non-Chromium rollout.

### PDF Verification Results
- **`rc_student_visa.pdf` (`RC-STU-001`):** `52,465` bytes, valid `%PDF-1.3` header, `demoWatermark` suppressed for non-demo data, includes Note 4 dynamic country `"United States"` (`UNRES-NOTE-001` adaptation tag), quarantined Education Loan section, and explicit `UNRES-ROUND-001` `$0.01 USD` discrepancy notice.
- **`rc_tourist_visa.pdf` (`RC-TRV-001`):** `52,029` bytes, valid `%PDF-1.3` header, includes 3-applicant invitee table (including non-parent `Sister` relationship), student inviter background (`PhD Robotics`, Imperial College London), and explicit `UNRES-NOTE-001`/`002` notices.
- **Interactive Browser PDF Download:** Triggered via UI in Chrome and Edge (`Download Vector PDF`, lazy-loading `pdfmake` + `vfs_fonts`) -> **PASS** (`0` errors).

---

## 6. 100-Row Benchmark Investigation (`TC-ANNEX-03`)

- **Observed Intermittent Symptom:** During an earlier concurrent `node --test tests/**/*.test.ts` execution, `TC-ANNEX-03: Performance reactivity benchmark (< 16ms for 100 rows)` once measured `24.56ms` wall-clock time before passing immediately at `8.30ms` on the next run.
- **Root Cause Found:**
  1. In `node --test`, independent suites (including Web Crypto `PBKDF2` 150,000-iteration encryption tests and `pdfmake` layout tests) execute concurrently across worker processes. Wall-clock `performance.now()` on the very first un-warmed `aggregateFinancialSummary` execution over 400 rows (plus 300 30-digit `Decimal` divisions inside `calculateRoundingDiscrepancy`) captured cold V8 JIT tier-up + CPU worker contention.
  2. `validateExchangeRate`, `validateAmountINR`, and `roundToTwoDecimals` in `src/domain/calculations/currency-converter.ts` redundantly wrapped pre-validated immutable `Decimal` instances in `new Decimal(...)`.
- **Fix Applied:** Added an `instanceof Decimal` fast-path in `validateExchangeRate`, `validateAmountINR`, and `roundToTwoDecimals` (`src/domain/calculations/currency-converter.ts`), eliminating redundant heap allocations without relaxing mathematical precision or domain boundary guards.
- **Measured Post-Fix Results:**
  - Dedicated 10-iteration profiler (`rc_validate_domain_and_pdfs.mjs`, 400 rows/run): **Cold 1st run = `2.98ms`**, **Warm median = `1.44ms`** (range `0.98ms – 2.90ms`).
  - Full concurrent `npm test` run (`88/88` passing across `20` suites): `TC-ANNEX-03` passed in **`12.72ms`** (`< 16ms`).
  - *Residual Note:* Because `TC-ANNEX-03` asserts raw un-warmed wall-clock time (`< 16ms`) alongside concurrent Node worker execution, extreme OS CPU starvation could theoretically push a cold CI runner run near 16ms even though warm UI reactivity takes `< 2ms`.

---

## 7. Verification Command Totals (Latest Run After All Source Edits)

- `npm run typecheck` (`tsc --noEmit`): **PASS** (`0` errors)
- `npm test` (`node --test tests/**/*.test.ts`): **PASS** (`88/88` passed across `20` suites, `0` failed, `0` skipped)
- `npm run build` (`vite build`): **PASS** (`2067` modules transformed in `644ms`; main entry `index-*.js` = **`96.65 kB`** / `29.01 kB` gzip)

---

## 8. Outstanding Risks

1. **Unapproved Statutory Accounting Rules (`UNRES-*`):** No legal sign-off exists yet from a practicing Chartered Accountant; generated certificates remain visibly flagged as provisional drafts.
2. **Untested Firefox Runtime:** Cross-browser behavior on Firefox (Web Crypto export/import, `<input type="file">`, IndexedDB quota prompts, `@media print`) is unverified.
3. **Ephemeral `sessionStorage` Lifecycle:** Closing browser tabs permanently discards unexported drafts by security design (`NFR-PRIV-001` / `R-STORE-001`); CAs must export `.enc.json` backups before ending sessions.
4. **Template Field Note (`studentDetails.course` vs. `courseName`):** Verified `src/domain/templates/certificate-builders.ts` binds to `touristClientDetails.studentDetails?.course` per Zod schema (`StudentInviterSchema`); custom test fixtures must use `.course`.

---

## 9. Practicing CA Approval Checklist (Pending — Do NOT Pre-Mark)

All four core unresolved accounting questions (and supporting open questions in `specs/open-questions.md`) remain explicitly flagged as provisional/unresolved in code, UI banners, and PDF footers. Practicing CA sign-off is required before enabling non-provisional final issuance:

- [ ] **`UNRES-LOAN-001` (Education Loan Accounting Classification):** Confirm whether sanctioned education loans (Annexure IV) must remain strictly reported in a standalone funding annexure, be added to financial capacity, or be deducted as a liability. *(Current defensive behavior: isolated under `pending_ca_review`, never added or deducted from Net Worth.)*
- [ ] **`UNRES-ROUND-001` (Subtotal Rounding Policy — Approach A vs. Approach B):** Confirm whether official visa certificates must preserve sum-of-rounded-rows (`Approach A`) or total-INR-divided-by-rate (`Approach B`), and confirm disclosure wording when `Δ > 0`. *(Current defensive behavior: provisional Approach B + mandatory discrepancy alert + locked `accountingApprovalStatus: 'unresolved'` and `certificateFinalEligibility: 'provisional_only'`.)*
- [ ] **`UNRES-NOTE-001` (Dynamic Destination Country Substitution in Note 4 / Clauses):** Formally approve dynamically injecting `proposedCountryOfVisit` (replacing hardcoded `"United States of America"`) across destination jurisdictions. *(Current behavior: marked `[ADAPTATION - PENDING CA APPROVAL per UNRES-NOTE-001]`.)*
- [ ] **`UNRES-NOTE-002` (Note 1 Rounding Disclaimer Wording):** Confirm amending *"nearest units of denomination"* to *"rounded off to two decimal places"* so disclaimer text matches printed cents/pence figures. *(Current behavior: explicitly tagged `[Note 1 wording adaptation per UNRES-NOTE-002 — pending final CA confirmation]`.)*
- [ ] **Supporting Open Items (`UNRES-INC-001`, `UNRES-PASS-001`, `UNRES-ASSET-001`, `UNRES-REL-001`):** Confirm annual income placement on certificate pages, single vs. co-sponsor passport rules for student visas, Phase-2 foreign currency direct assets policy, and non-parent invitee phrasing.
