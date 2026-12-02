# Project Bala (VisaCert Studio) — Complete Live Browser E2E Validation Report

**Validation Date:** 2026-11-29  
**Application Version:** `project-bala@1.0.0` (Vite 8.3.4 / React 19 / TypeScript strict)  
**Target Server Tested:** Live `npm run dev` (`http://localhost:3000/`)  
**Browsers Tested:** Google Chrome (headless via Playwright `playwright-core`) & Microsoft Edge (headless via Playwright `playwright-core`)  
**Untested Browsers:** Mozilla Firefox (**NOT TESTED** — Firefox binary and Playwright Firefox runtime absent on test host)  
**Machine-Readable Results:** [`e2e-results.json`](file:///E:/project2/CA/e2e-results.json)

---

## Final Engineering Decision

### **`C. NOT READY – BLOCKING DEFECTS FOUND`**

Do **not** present manual Tourist Visa entry to a practicing Chartered Accountant until **`DEFECT-01`** is resolved (see [`CA_LIVE_E2E_DEFECTS.md`](file:///E:/project2/CA/CA_LIVE_E2E_DEFECTS.md)). All Student Visa manual calculations, 1-click Demo Profiles, row add/edit/delete, 100-row scaling, rounding discrepancy alerts, reload recovery, `SecurityError` fallback, and A4 PDF rendering pass, **except** any manual Tourist Visa workflow (and stepping past Step 5 on the Tourist Demo profile) is blocked at Step 5 (`Client Details`).

---

## 1. Executive Test Layer Breakdown

| Verification Layer | Execution Scope | Latest Result | Notes |
| --- | --- | --- | --- |
| **Unit Tests** (`npm test`) | `decimal.js` arithmetic, rounding discrepancy engine, amount-to-words, financial engine, Zod schemas | Included inside `88/88` passing across `20` suites | Pure Node runner (`455.11ms`) |
| **Integration Tests** (`npm test`) | Wizard state machine (`sessionStorage` recovery/quota/corruption guards), workspace security, template & `pdfmake` builders, AES-GCM-256 crypto | Included inside `88/88` passing across `20` suites | Exact `TS` strict compilation (`tsc --noEmit` = `0` errors); `vite build` = `680ms` (`96.65 kB` main JS) |
| **Actual Browser E2E Tests** (`full_live_e2e.mjs`) | Real Vite dev server + headless **Chrome** & **Edge** DOM interaction across Phases 1–12 | **17 PASS, 1 FAIL (`TC-P7-01`), 1 NOT TESTED (`TC-P12-FIREFOX`)** *(plus visual preview table clipping spotted in `14_mobile_375.png`)* | Zero console errors, zero page errors, zero failed requests, zero external requests |
| **Manual PDF Inspection** | Page-by-page visual + OCR verification of fresh browser-downloaded PDFs & discrepancy PDF | **3 PDFs inspected across 9 pages total** | Identified missing-glyph box `▯` on `⚠️` emoji in discrepancy PDF (`DEFECT-03`) and missing watermark on manual Student PDF (`DEFECT-04b`) |
| **Untested Areas** | Mozilla Firefox cross-browser run; manual Tourist Visa progression past Step 5 (blocked by `DEFECT-01`); commercial backend/auth/cloud (intentionally out of scope) | **NOT TESTED / BLOCKED** | Listed explicitly below |

---

## 2. Detailed Browser E2E Test Matrix (`e2e-results.json`)

| Test ID | Phase | Browser | Description | Action Performed | Expected Result | Actual Result | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- | :---: | --- |
| `TC-P1-01` | Phase 1 | Chrome | App loads via Vite dev server | Navigate to `http://localhost:3000` | Dashboard renders cleanly, 0 errors/external requests | `consoleErrors=0, pageErrors=0, externalRequests=0` | **PASS** | `screenshots/00_dashboard.png` |
| `TC-P2-01` | Phase 2 | Chrome | Welcome Login, Sign Up, Save Prompt & Guest flow | Click Login -> Sign Up -> Continue as Guest | Demo badges & save prompt shown; Guest reaches Step 2 without skipping | `login=true, signup=true, noCloud=true, prompt=true, step2Reached=true` | **PASS** | `screenshots/01_welcome_entry.png` |
| `TC-P3-01` | Phase 3 | Chrome | Cert Select, Back/Forward & Dashboard New Cert | Toggle Tourist -> Continue -> Back -> Dashboard New Cert | State persists; New Cert opens Step 2 | `touristAfterBack=true, dashboardNewCert=true` | **PASS** | `screenshots/02_cert_select.png` |
| `TC-P4-01` | Phase 4 | Chrome | CA Details validation & Individual vs Partner FRN | Submit blank CA form; toggle Partner/Individual; fill Arjun CA data | Validation blocks empty; FRN hides on Individual, shows on Partner | `emptyBlocked=true, frnIndividualVisible=false, frnPartnerVisible=true` | **PASS** | `screenshots/03_ca_details.png` |
| `TC-P5-01` | Phase 5 | Chrome | Currency presets & manual FX edits (UK/CA/US) | Select UK@108.20 -> Canada@62 -> US@85 | Editable rate inputs & matching ISO codes | `UK=GBP@108.20, CA=CAD@62, US=USD@85` | **PASS** | `screenshots/04_currency_fx.png` |
| `TC-P6-01` | Phase 6 | Chrome | Student Visa complete workflow (`Arjun Kumar`, USD@85) | Enter CA, USD@85, Loan Yes, Annex I–V exact values -> Preview | Net Worth `₹2,63,00,000` (`$309,411.76`), Ann III `₹20,50,000` separate, Loan `₹45,00,000` pending review | Exact match on live ribbon, summary & downloaded PDF | **PASS** | `screenshots/06_student_annexures.png`, `07_student_preview.png` |
| `TC-P5-02` | Phase 5 | Chrome | Live FX change recalculates all totals cleanly | Switch Student dataset USD@85 -> GBP@108.20 | Net Worth recalculates to `£243,068.39 GBP` (`Decimal` half-up) | `₹ 2,63,00,000 = £ 243,068.39 GBP` | **PASS** | Live DOM check |
| `TC-P10-01` | Phase 10 | Chrome | Reload recovery, post-recovery edit, client deletion & storage isolation | Save Snapshot -> `reload()` -> edit back to USD@85 -> Delete Client | Recovers, recalculates, `localStorage=0`, deleted client purged from draft & workspace | `recovered=true, localLen=0, draftHasArjun=false, wsHasArjun=false` | **PASS** | Session storage audit |
| **`TC-P7-01`** | **Phase 7** | **Chrome** | **Manual Tourist Visa advances Step 5 Client Details -> Step 6 Annexures** | Fill all visible Tourist fields (2 applicants, Employed inviter `Kiran Kumar`), click Continue | Advances cleanly to Step 6 Annexures | **BLOCKED on Step 5!** Alert: `"College name is required · College address is required · Course is required"` | **FAIL** | `screenshots/08_tourist_client.png`, `08b_tourist_client_blocked.png` |
| `TC-P7-02` | Phase 7 | Chrome | Tourist Demo profile displays multi-applicants, employer, GBP & excludes loan | Load 1-Click `Tourist Demo` -> inspect Preview & Annexures -> download PDF | Applicants, employer, GBP `£181,146.03`, no Annexure IV | `loanHidden=true, hasGBP181146=true, pdfBytes=53660` | **PASS** | `screenshots/09_tourist_annexures.png`, `10_tourist_preview.png` |
| `TC-P9-01` | Phase 9 | Chrome | Explicit 1-cent rounding discrepancy (`3 × ₹1,00,000 @ 84.50`) | Enter 3 × ₹1L rows @ USD 84.50 -> inspect Annexures ribbon & Preview | Ribbon & Preview show `Δ $0.01 USD`, unresolved/provisional state preserved | `discRibbon="...₹ 3,00,000 = $ 3,550.30 USD Rounding Delta: $0.01 USD"` | **PASS** | `screenshots/11_discrepancy_preview.png` |
| `TC-P8-01` | Phase 8 | Chrome | Boundary inputs & 100 interactive rows in Annexure I | Enter decimals (`123456.78`), invalid text (`abc`), long address, add 100 rows | 100 rows added & live total recalculated without crash | `propCount=100, 97Clicks+EditMs=8294ms, ₹ 3,73,456.78 = $ 4,419.61 USD` | **PASS** | `e2e-results.json` |
| `TC-P12-Desktop_1440` | Phase 12 | Chrome | Viewport `1440×900` overflow check | Measure `scrollWidth` vs `clientWidth` | `hasOverflow=false` | `1440 === 1440` | **PASS** | — |
| `TC-P12-Laptop_1280` | Phase 12 | Chrome | Viewport `1280×800` overflow check | Measure & screenshot | `hasOverflow=false` | `1280 === 1280` | **PASS** | `screenshots/12_laptop_1280.png` |
| `TC-P12-Tablet_768` | Phase 12 | Chrome | Viewport `768×1024` overflow check | Measure & screenshot | `hasOverflow=false` | `768 === 768` | **PASS** | `screenshots/13_tablet_768.png` |
| `TC-P12-Mobile_375` | Phase 12 | Chrome | Viewport `375×812` overflow check | Measure & screenshot | `hasOverflow=false`, no inner table clipping | Document `scrollWidth=375`, **but inner printable sheet tables clip horizontally** (`DEFECT-02`) | **PASS** *(see `DEFECT-02`)* | `screenshots/14_mobile_375.png` |
| `TC-P10-02` | Phase 10 | Chrome | Graceful fallback when `sessionStorage` throws `SecurityError` | Override `window.sessionStorage` getter -> open Certificates | Storage warning banner shown, 0 uncaught errors | Warning banner displayed; `failPageErrors=0` | **PASS** | Chrome context check |
| `TC-P12-EDGE` | Phase 12 | Edge | Complete Student Visa E2E + PDF generation in Edge | Complete Student Visa (`₹85,00,000 @ 85`), download PDF | `$100,000.00 USD`, valid PDF downloaded, 0 errors | `ribbon="...$ 100,000.00 USD"`, `pdfBytes=47964`, `errors=0` | **PASS** | Edge headless verification |
| **`TC-P12-FIREFOX`** | Phase 12 | Firefox | Cross-browser E2E in Mozilla Firefox | Check local Firefox binary & runtime | Execute full suite in Firefox | Not installed on Windows verification host | **NOT TESTED** | — |

---

## 3. Manual PDF Inspection Summary (Phase 11)

Inspected every page visually & via OCR for:
1. [`docs/samples/Fresh_Student_Visa_E2E.pdf`](file:///E:/project2/CA/docs/samples/Fresh_Student_Visa_E2E.pdf) (3 pages, browser-downloaded from Phase 6):
   - **Verified:** CA firm header (`PROJECT BALA DEMO ASSOCIATES`), CA Name (`Demo Chartered Accountant`, Individual, M.No `123456`), UDIN (`26123456DEMO998877 (Manual Entry — Unverified)`), Applicant (`Arjun Kumar`, `S/o Ravi Kumar`, `DEMO123456`), Destination (`United States of America`), Rate (`1 USD = INR 85.00`), Net Worth (`Rs. 2,63,00,000` / `$309,411.76 USD` + Words), Segregated Annual Income (`Rs. 20,50,000` / `$24,117.65 USD`), Quarantined Education Loan (`Rs. 45,00,000` / `$52,941.18 USD`, `Pending CA Review`), and full Annexures I–V on Page 3. Clean A4 margins, zero overlapping text, zero clipped columns.
   - **Issues Noted:** Missing diagonal `DEMO — FICTIONAL DATA` watermark (`DEFECT-04b`); justified text renders slightly wide spacing in `S/ o`; Individual CA hides `FRN 012345X` (`DEFECT-04a`).
2. [`docs/samples/Fresh_Tourist_Visa_E2E_DemoProfile.pdf`](file:///E:/project2/CA/docs/samples/Fresh_Tourist_Visa_E2E_DemoProfile.pdf) (3 pages, browser-downloaded via Tourist Demo):
   - **Verified:** Multi-applicant passport table (`Mr. Subramanian Demo Krishnan`, `Mrs. Kavitha Demo Krishnan`), employer (`Thames FinTech Advisory Ltd.`), repeated header across Page 1->2 summary table break, GBP Net Worth (`£181,146.03`), Segregated Income (`£7,208.87`), Statutory Notes, ICAI seal & UDIN, Page 3 Annexures (zero Education Loan section), diagonal `DEMO — FICTIONAL DATA` watermark.
3. Discrepancy Stress PDF (`disc_student.pdf`, 3 pages, Phase 9 `3 × ₹1,00,000 @ 84.50`):
   - **Verified:** `$3,550.30 USD` aggregate total and amber discrepancy callout visible cleanly on Page 1.
   - **Issue Noted:** Warning box prefix renders a missing-glyph tofu box `▯` instead of `⚠️` (`DEFECT-03`).

---

## 4. Phase 13 Baseline Regression Summary

- `npm run typecheck` (`tsc --noEmit`): **PASS** (`0` errors)
- `npm test` (`node --test tests/**/*.test.ts`): **PASS** (`88/88` passing across `20` suites in `455.11ms`; `TC-ANNEX-03`: `9.71ms`)
- `npm run build` (`vite build`): **PASS** (`2067` modules transformed in `680ms`; main entry `index-*.js` = `96.65 kB` / `29.02 kB` gzip)
- Baseline vs Post-E2E Code Delta: **No regressions** (application source code was left strictly unmodified during this E2E validation).

---

## 5. Blocking Defects & Unresolved CA Decisions

### Blocking Defects
- **`DEFECT-01` (Critical Blocker):** Manual Tourist Visa workflow is blocked at Step 5 (`Client Details`) because hidden `studentDetails` empty fields fail Zod validation even when `inviterStatus === 'employed'` (and vice versa). See [`CA_LIVE_E2E_DEFECTS.md`](file:///E:/project2/CA/CA_LIVE_E2E_DEFECTS.md).

### Separate Unresolved CA Accounting Decisions (`specs/open-questions.md`)
All four core CA accounting policy questions remain **unresolved** and protected behind defensive UI/PDF safeguards:
1. **`UNRES-LOAN-001`:** Sanctioned Education Loan treatment (quarantined under `pending_ca_review`; neither added nor deducted).
2. **`UNRES-ROUND-001`:** Subtotal rounding policy (Approach A sum-of-rounded-rows vs. Approach B converted aggregate; currently provisional Approach B with explicit delta banner and locked `'unresolved'` state).
3. **`UNRES-NOTE-001`:** Dynamic destination country injection in Note 4 and tourist clauses.
4. **`UNRES-NOTE-002`:** Amending Note 1 wording from *"nearest units of denomination"* to *"two decimal places"*.
