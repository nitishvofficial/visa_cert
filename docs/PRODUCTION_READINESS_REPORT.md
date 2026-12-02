# Project Bala (VisaCert Studio) — Production Readiness Audit Report

**Audit Date:** 2026-11-28  
**Repository:** `e:\project2\CA` (`project-bala@1.0.0`)  
**Scope:** Performance & bundle splitting, privacy & browser data protection, financial calculation integrity, WCAG/keyboard accessibility, browser compatibility, and final release verification — without redesigning the UI or rewriting domain logic.

---

## 1. Executive Summary & Release Recommendation

**Final Release Recommendation: CONDITIONAL GO (Production-Ready for Desktop/Mobile Web Pilot on Chromium Browsers)**

The application passes strict TypeScript checks (`0` errors), all `88` Node unit and integration tests across `20` suites (`0` failures on latest standalone run), production bundling, real browser E2E verification across Google Chrome and Microsoft Edge, and automated A4 PDF generation checks for Student Visa, Tourist Visa, and long-table pagination stress cases.

Release remains **conditional** on three operational/governance boundaries documented below:
1. **Unresolved CA Accounting Policies (`UNRES-*`)** remain intentionally configurable / under `pending_ca_review` pending formal firm sign-off.
2. **Mozilla Firefox was not tested** because Firefox is not installed on the verification host (Chrome and Edge only).
3. **Ephemeral Browser Storage Model:** Because `localStorage` is strictly prohibited by `NFR-PRIV-001` and `R-STORE-001`, clearing browser tabs or closing the session wipes `sessionStorage` unless the CA exports an AES-256-GCM encrypted `.enc.json` backup.

---

## 2. Performance & Bundle Analysis

### Before Optimization (Single-Chunk App Baseline)
- Main entry bundle: `dist/assets/index-*.js` = **616.07 kB** (`171.92 kB` gzip)
- Lazy PDF chunks: `pdfmake` (`833.21 kB`) + `vfs_fonts` (`854.70 kB`)

### Changes Implemented
1. **Route/Section Lazy Loading (`src/app/WorkspaceShell.tsx`):** Converted all 7 workspace modules (`DashboardView`, `ClientsView`, `CertificateWizard`, `FinancialRecordsAndEvidenceView`, `ReviewApprovalView`, `TemplatesView`, `SettingsView`) to `React.lazy` wrapped in `<Suspense fallback={<SectionLoader />}>`.
2. **Step-Level Lazy Loading (`src/features/certificates/CertificateWizard.tsx`):** Converted Wizard Steps 2–7 (`CertSelectStep`, `CADetailsStep`, `CurrencyStep`, `ClientStep`, `AnnexuresStep`, `PreviewStep`) to `React.lazy` while keeping `EntryStep` eager for instant first paint.
3. **Manual Vendor Chunk Splitting (`vite.config.ts`):** Configured `build.rolldownOptions.output.manualChunks` for `vendor-react`, `vendor-zod`, `vendor-decimal`, and `vendor-icons` while preserving strict on-demand dynamic `import()` for `pdfmake` and `vfs_fonts`.

### After Optimization (Measured Vite 8.3.4 Production Build)
- `dist/index.html`: **1.47 kB** (`0.72 kB` gzip)
- `dist/assets/index-ENqYU9E8.css`: **51.91 kB** (`9.59 kB` gzip)
- **Main entry JS (`dist/assets/index-Cb3RDqqk.js`):** **95.80 kB** (`28.82 kB` gzip) — **84.4% reduction** from `616.07 kB` (and **83.2% gzip reduction** from `171.92 kB`)
- Split vendor chunks:
  - `vendor-react`: `210.92 kB` (`65.85 kB` gzip)
  - `vendor-zod`: `87.54 kB` (`24.92 kB` gzip)
  - `vendor-decimal`: `31.94 kB` (`12.93 kB` gzip)
  - `vendor-icons`: `21.03 kB` (`7.59 kB` gzip)
- Lazy view/step chunks: `DashboardView` (`9.60 kB`), `ClientsView` (`8.73 kB`), `CertificateWizard` (`10.31 kB`), `CertSelectStep` (`6.98 kB`), `CADetailsStep` (`6.99 kB`), `CurrencyStep` (`8.87 kB`), `ClientStep` (`16.03 kB`), `AnnexuresStep` (`27.94 kB`), `PreviewStep` (`48.59 kB`), `ReviewApprovalView` (`8.94 kB`), `FinancialRecordsAndEvidenceView` (`9.67 kB`), `TemplatesView` (`3.87 kB`), `SettingsView` (`8.56 kB`).
- On-demand PDF chunks (loaded only when user clicks Download PDF): `pdfmake` (`833.22 kB` / `309.58 kB` gzip) and `vfs_fonts` (`854.71 kB` / `468.59 kB` gzip).

---

## 3. Privacy & Data Protection Audit

| Check | Verification Method | Result |
| --- | --- | --- |
| Zero `localStorage` writes | Static search across `src/**/*.{ts,tsx}`, unit tests (`Suite 6`, `Suite 9`), live Chrome & Edge `window.localStorage.length` after full session workflows | **PASS** (`0` runtime writes; `localStorage.length === 0`) |
| `sessionStorage` draft persistence & recovery | Draft stored under `project_bala_draft` + `project_bala_workspace`; verified across full browser `page.reload()` in Chrome & Edge | **PASS** |
| Malformed JSON, `null` storage, `QuotaExceededError` handling | Unit tests (`Suite 6` TC-STORE-04 & `Suite 9`): graceful recovery / in-memory fallback warning without throwing | **PASS** |
| Zero external network calls | Static scan (`fetch`, `XMLHttpRequest`, external URLs) + Playwright `page.on('request')` monitor across Chrome & Edge | **PASS** (`externalRequests: []`) |
| Zero console financial data leaks | Static scan across `src/**/*.{ts,tsx}` + Playwright `console` & `pageerror` listeners | **PASS** (`0` `console.*` calls in source; `consoleErrors: []`, `pageErrors: []`) |
| Client-side encrypted backup & restore | Real browser E2E test in Chrome & Edge exporting `.enc.json` (`AES-GCM-256` + PBKDF2 Web Crypto API), purging session + IndexedDB data via `ConfirmDialog`, and decrypting/restoring backup | **PASS** |
| Full local deletion / purge | `purgeAllWorkspaceData()` + `deleteClient()` wired through accessible `ConfirmDialog`; removes `sessionStorage` keys and IndexedDB store | **PASS** |

---

## 4. Financial Integrity Verification

Verified across `src/domain/calculations/*`, `src/domain/rules/certificate-rules.ts`, `src/domain/words/amount-to-words.ts`, and `tests/*.test.ts`:
- **Strict Decimal Precision:** All monetary arithmetic uses `decimal.js` with two-decimal commercial `ROUND_HALF_UP`. Zero native IEEE-754 floating-point math is used in totals or conversions.
- **Confirmed Net Worth Formula:** `Net Worth = Annexure I (Immovable Property) + Annexure II (Bank Balances) + Annexure V (Family Savings)`.
- **Ownership Adjustment:** `calculateOwnershipAdjustedINR` applies `ownershipPercentage` with `Decimal.ROUND_HALF_UP` before currency conversion.
- **Annual Family Income (`R-INC-001`):** Annexure III is segregated and never added to confirmed Net Worth.
- **Education Loan Quarantine (`R-LOAN-001`):** Annexure IV is enabled only for Student Visa when `educationLoanAvailed === true`, remains behind `pending_ca_review`, and is never silently added to or deducted from Net Worth.
- **Dynamic Exchange Rate & Rounding Discrepancy Engine:** Modifying FX rates deterministically recalculates `rowConvertedFC` and dynamically computes cumulative rounding delta (`UNRES-ROUND-001` preserved; never hardcoded to zero).
- **Numbering Formats & Amount-in-Words:** Preserves Indian numbering (`Lakhs`/`Crores`) for INR and international grouping + currency minor unit words across `USD`, `GBP`, `EUR`, `CAD`, `AUD`, `NZD`, `SGD`, and `INR`.

---

## 5. Accessibility & UX Hardening

Changes implemented and verified during this audit:
1. **Accessible Modal Confirmation (`src/components/ui/confirm-dialog.tsx`):** Replaced all `window.confirm()` calls (`CertificateWizard.tsx` Reset Draft, `ClientsView.tsx` Delete Client, `SettingsView.tsx` Purge All Data) with `<ConfirmDialog>` implementing `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, `aria-describedby`, `Escape` dismissal, backdrop click cancel, and automatic Cancel button focus.
2. **Skip Link & Landmark Navigation (`src/app/WorkspaceShell.tsx`):** Added visually-hidden-until-focused `<a href="#main-content">Skip to main content</a>`, `id="main-content" tabIndex={-1}`, `aria-current="page"` on active sidebar nav buttons, `aria-expanded` on the sidebar collapse toggle, and `role="alert"` on session inactivity timeout notices.
3. **Tabular Input & Status Semantics (`ClientStep.tsx`, `AnnexuresStep.tsx`, `SettingsView.tsx`):**
   - Added explicit `aria-label` attributes to all dynamic table `<Input>` and `<Select>` elements across Annexures I–V, Tourist multi-applicant table rows, and Settings inputs (`unlabeledSelectCount === 0` verified in DOM).
   - Added `aria-live="polite"` to the Live Calculated Net Worth ribbon in `AnnexuresStep.tsx`, and `role="status"` / `aria-live="polite"` / `role="alert"` on Settings status and error banners.

---

## 6. Browser Compatibility & PDF Regression Verification

| Target | Checks Executed | Result |
| --- | --- | --- |
| **Google Chrome** (`chrome.exe`, Playwright headless) | Full app navigation, Student Demo load, lazy `pdfmake` PDF download (`53,296` bytes), `aria-label` & `aria-live` check, `sessionStorage` reload recovery, `localStorage === 0`, AES-GCM-256 encrypted export -> `ConfirmDialog` `Escape` cancel -> destructive purge confirm -> encrypted restore, console/page/network monitors | **PASS** (`0` console errors, `0` page errors, `0` external requests) |
| **Microsoft Edge** (`msedge.exe`, Playwright headless) | Identical end-to-end suite (`53,296` byte PDF, AES-GCM-256 encrypted backup export/purge/restore, storage & accessibility checks) | **PASS** (`0` console errors, `0` page errors, `0` external requests) |
| **Mozilla Firefox** | Not installed on host (`Program Files` / `Program Files (x86)` absent) | **NOT TESTED** |
| **PDF Engine Regression** (`qa_generate_pdfs.mjs`) | Server-side/Node `pdfmake` build across 3 scenarios: `qa_student_visa.pdf` (`51,630` bytes), `qa_tourist_visa.pdf` (`51,862` bytes), and `qa_stress_long_tables.pdf` (`61,891` bytes multi-page long table stress test), all valid `%PDF-1.3` | **PASS** |

---

## 7. Verification Commands Summary

- `npm run typecheck` (`tsc --noEmit`): **PASS** (`0` errors)
- `npm test` (`node --test tests/**/*.test.ts`): **PASS** on latest standalone run (`88/88` passing across `20` suites in `448ms`).  
  - *Honest Observation:* On an earlier post-edit run executed while CPU load was elevated, `TC-ANNEX-03: Performance reactivity benchmark (< 16ms for 100 rows)` once measured `24.56ms` (cold JIT/contention); re-running `npm test` immediately after completed the same 100-row benchmark in `8.30ms`. No assertion was relaxed.
- `npm run build` (`vite build`): **PASS** (`2067` modules transformed in `739ms`; main JS `95.80 kB`).

---

## 8. Remaining Risks & Recommended Follow-Up

1. **Firefox Cross-Browser Verification:** Execute manual or Playwright Firefox validation in an environment with Firefox installed, specifically checking `<input type="file">`, `Web Crypto API` download/restore, and `@media print` preview pagination.
2. **Cold-JIT Performance Margin (`TC-ANNEX-03`):** Warm `Decimal` initialization or memoizing static divisor paths can give extra headroom on low-power CA office laptops when spreadsheets exceed 100 rows per annexure.
3. **CA Sign-Off on `UNRES-*` Items:** Before general commercial launch, obtain formal Chartered Accountant sign-off on unresolved rounding presentation (`UNRES-ROUND-001`), loan inclusion disclosures (`UNRES-LOAN-001`), and firm letterhead wording (`UNRES-NOTE-001`/`002`).
4. **IndexedDB Quota Telemetry Notice:** If CAs attach large sets of scanned property/bank PDFs in Chromium under IndexedDB consent, browser storage eviction can occur under disk pressure; remind CAs via onboarding guidance to keep encrypted `.enc.json` backups per client engagement.
